"""All SQL for Flip 7 scoreboards.

Unlike the other repositories, the write functions do NOT commit (except
``charge_write``, which has to survive a refusal). Each write in
the service is several statements under the lock ``touch_game`` takes, so the
service commits once at the end and a refusal part way through leaves nothing.
"""

from datetime import timedelta

from sqlalchemy import case, delete, func, insert, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models import Flip7Game, Flip7Player, Flip7Score


def insert_game(db: Session, code: str) -> bool:
    """False when the code is already in use, so the caller can draw another."""
    stmt = (
        pg_insert(Flip7Game)
        .values(code=code)
        .on_conflict_do_nothing(index_elements=[Flip7Game.code])
        .returning(Flip7Game.code)
    )
    return db.execute(stmt).scalar_one_or_none() is not None


def delete_idle_games(db: Session, idle_for: timedelta) -> None:
    """Players and scores go with the game, by cascade."""
    db.execute(delete(Flip7Game).where(Flip7Game.updated_at < func.now() - idle_for))


def get_versions(db: Session, code: str) -> tuple[int, int | None] | None:
    """(version, restarted_version), or None when there is no such game."""
    row = db.execute(
        select(Flip7Game.version, Flip7Game.restarted_version).where(Flip7Game.code == code)
    ).one_or_none()
    return None if row is None else (row.version, row.restarted_version)


def charge_write(db: Session, code: str, window: timedelta) -> int | None:
    """Count one write against the game's fixed window and return the new count,
    or None when there is no such game. Same single-statement shape, and the same
    reasons for it, as ``increment_rate_limit``."""
    expired = Flip7Game.write_window_start < func.now() - window
    count = db.execute(
        update(Flip7Game)
        .where(Flip7Game.code == code)
        .values(
            write_window_start=case((expired, func.now()), else_=Flip7Game.write_window_start),
            write_count=case((expired, 1), else_=Flip7Game.write_count + 1),
        )
        .returning(Flip7Game.write_count)
    ).scalar_one_or_none()
    db.commit()
    return count


def touch_game(db: Session, code: str) -> int | None:
    """Bump the version and return it, or None when there is no such game.

    The UPDATE also holds the row lock until commit, so writes to one game run
    one at a time and the checks made after it cannot go stale.
    """
    return db.execute(
        update(Flip7Game)
        .where(Flip7Game.code == code)
        .values(version=Flip7Game.version + 1, updated_at=func.now())
        .returning(Flip7Game.version)
    ).scalar_one_or_none()


def list_players(db: Session, code: str) -> list[tuple[int, str, int]]:
    """(id, name, first_round), in the order they joined."""
    rows = db.execute(
        select(Flip7Player.id, Flip7Player.name, Flip7Player.first_round)
        .where(Flip7Player.game_code == code)
        .order_by(Flip7Player.id)
    )
    return [(row.id, row.name, row.first_round) for row in rows]


def list_scores(db: Session, code: str) -> list[tuple[int, int, int]]:
    """(player_id, round, points) for every score in the game."""
    rows = db.execute(
        select(Flip7Score.player_id, Flip7Score.round, Flip7Score.points)
        .join(Flip7Player, Flip7Player.id == Flip7Score.player_id)
        .where(Flip7Player.game_code == code)
    )
    return [(row.player_id, row.round, row.points) for row in rows]


def insert_player(db: Session, code: str, name: str, first_round: int) -> None:
    db.execute(pg_insert(Flip7Player).values(game_code=code, name=name, first_round=first_round))


def delete_player(db: Session, player_id: int) -> None:
    db.execute(delete(Flip7Player).where(Flip7Player.id == player_id))


def save_last_game(db: Session, code: str, restarted_version: int) -> None:
    """Copy the scores aside before a restart deletes them."""
    last_game = {
        "first_rounds": [[player_id, first] for player_id, _, first in list_players(db, code)],
        "scores": [list(score) for score in list_scores(db, code)],
    }
    db.execute(
        update(Flip7Game)
        .where(Flip7Game.code == code)
        .values(last_game=last_game, restarted_version=restarted_version)
    )


def restore_last_game(db: Session, code: str) -> None:
    """Put back what ``save_last_game`` kept. Only valid while nothing has been
    written since the restart: the players must be the same and have no scores."""
    last_game = db.execute(select(Flip7Game.last_game).where(Flip7Game.code == code)).scalar_one()
    for player_id, first_round in last_game["first_rounds"]:
        db.execute(
            update(Flip7Player).where(Flip7Player.id == player_id).values(first_round=first_round)
        )
    if last_game["scores"]:
        db.execute(
            insert(Flip7Score),
            [{"player_id": p, "round": r, "points": pts} for p, r, pts in last_game["scores"]],
        )


def reset_scores(db: Session, code: str) -> None:
    """Delete every score and put every player back in from round 1."""
    players = select(Flip7Player.id).where(Flip7Player.game_code == code)
    db.execute(delete(Flip7Score).where(Flip7Score.player_id.in_(players)))
    db.execute(update(Flip7Player).where(Flip7Player.game_code == code).values(first_round=1))


def upsert_score(db: Session, player_id: int, round_number: int, points: int) -> None:
    db.execute(
        pg_insert(Flip7Score)
        .values(player_id=player_id, round=round_number, points=points)
        .on_conflict_do_update(
            index_elements=[Flip7Score.player_id, Flip7Score.round], set_={"points": points}
        )
    )


def delete_score(db: Session, player_id: int, round_number: int) -> None:
    db.execute(
        delete(Flip7Score).where(
            Flip7Score.player_id == player_id, Flip7Score.round == round_number
        )
    )
