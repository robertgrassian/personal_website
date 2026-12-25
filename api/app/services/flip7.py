"""Rules for Flip 7 scoreboards.

Totals, the current round and the winner are derived from the score rows on every
read and never stored, so correcting an old score corrects everything else.
"""

import secrets
import uuid
from datetime import timedelta

from fastapi import status
from sqlalchemy.orm import Session

from app.core.errors import DomainError
from app.models.flip7 import CODE_ALPHABET, CODE_LENGTH
from app.repositories import flip7 as flip7_repo
from app.schemas.flip7 import Flip7GameRead, Flip7PlayerRead
from app.services import rate_limit

WINNING_SCORE = 200
MAX_PLAYERS = 20

# Long enough to finish a game another evening, short enough to free the code.
IDLE_GAME_LIFETIME = timedelta(days=7)

# One budget for the whole site, because there is no account to charge and
# keying on IP addresses would mean storing them. The cost is that a script could
# use up the hour's budget for everyone; games already running are unaffected.
_CREATE_LIMIT_KEY = uuid.UUID(int=0)
_CREATE_LIMIT_BUCKET = "flip7_create"
CREATE_LIMIT_MAX = 60
_CREATE_LIMIT_WINDOW = timedelta(hours=1)

# Per game, so flooding one game cannot lock out another. The busiest honest
# minute is a full table entering a round and then correcting it: 40 writes.
WRITE_LIMIT_MAX = 120
_WRITE_LIMIT_WINDOW = timedelta(minutes=1)

_CODE_ATTEMPTS = 10


class GameNotFoundError(DomainError):
    status_code = status.HTTP_404_NOT_FOUND

    def __init__(self, code: str) -> None:
        super().__init__(f"There is no game {code}.")


class PlayerNotFoundError(DomainError):
    status_code = status.HTTP_404_NOT_FOUND

    def __init__(self) -> None:
        super().__init__("That player is no longer in the game.")


class PlayerNameError(DomainError):
    status_code = status.HTTP_422_UNPROCESSABLE_CONTENT


class GameConflictError(DomainError):
    """The request is well formed but the game has moved past it, or is full."""

    status_code = status.HTTP_409_CONFLICT


class NoFreeCodeError(DomainError):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    def __init__(self) -> None:
        super().__init__("Couldn't find a free game code. Try again.")


def derive_game(
    code: str,
    version: int,
    players: list[tuple[int, str, int]],
    scores: list[tuple[int, int, int]],
    *,
    can_undo_restart: bool = False,
) -> Flip7GameRead:
    """The whole scoreboard from its rows: (id, name, first_round) per player and
    (player_id, round, points) per score."""
    by_player: dict[int, dict[int, int]] = {player_id: {} for player_id, _, _ in players}
    for player_id, round_number, points in scores:
        # A player added or removed between the two reads can leave a stray score.
        if player_id in by_player:
            by_player[player_id][round_number] = points
    last_scored = max((r for rounds in by_player.values() for r in rounds), default=0)

    def missing(round_number: int) -> list[int]:
        return [
            player_id
            for player_id, _, first_round in players
            if first_round <= round_number and round_number not in by_player[player_id]
        ]

    # The first round someone still owes a score for, so clearing an old score
    # brings the game back to that round until it is filled in again.
    current = 1
    while players and not missing(current):
        current += 1

    # Order and place ignore a round still being entered, so rows hold still while
    # people add scores and move once, when the round is complete. Totals do not
    # wait. Only the LAST round is ever held back: clearing an old score reopens
    # its round but must not throw away the order from every round since.
    settled = last_scored - 1 if missing(last_scored) else last_scored
    standing = {
        player_id: sum(points for r, points in rounds.items() if r <= settled)
        for player_id, rounds in by_player.items()
    }

    reads = [
        Flip7PlayerRead(
            id=player_id,
            name=name,
            place=1 + sum(other > standing[player_id] for other in standing.values()),
            total=sum(by_player[player_id].values()),
            scores=[by_player[player_id].get(r) for r in range(1, last_scored + 1)],
        )
        for player_id, name, _ in players
    ]
    # sorted() is stable, so tied players keep the order they joined in.
    reads = sorted(reads, key=lambda p: p.place)

    # A win is only decided between rounds, once everyone has scored the last
    # one. Two players level at the top play on.
    # By then every round has settled, so the order below is the order by total.
    round_complete = last_scored < current
    clear_leader = reads and (len(reads) == 1 or reads[1].total < reads[0].total)
    won = round_complete and clear_leader and reads[0].total >= WINNING_SCORE
    winner_id = reads[0].id if won else None

    return Flip7GameRead(
        code=code,
        version=version,
        round=current,
        waiting_on=[] if winner_id is not None else missing(current),
        winner_id=winner_id,
        can_undo_restart=can_undo_restart,
        players=reads,
    )


def _load(db: Session, code: str, version: int, *, can_undo_restart: bool = False) -> Flip7GameRead:
    return derive_game(
        code,
        version,
        flip7_repo.list_players(db, code),
        flip7_repo.list_scores(db, code),
        can_undo_restart=can_undo_restart,
    )


def _open_for_write(db: Session, code: str) -> Flip7GameRead:
    """Charge the write, then lock the game and return it as it stood. Its version
    is already the new one.

    Charged and committed before any other work, so requests that end up refused
    count too, and one that is over the limit costs a single statement."""
    count = flip7_repo.charge_write(db, code, _WRITE_LIMIT_WINDOW)
    if count is None:
        raise GameNotFoundError(code)
    if count > WRITE_LIMIT_MAX:
        raise rate_limit.RateLimitedError(
            "Too many changes to this game at once. Wait a minute and try again.",
            int(_WRITE_LIMIT_WINDOW.total_seconds()),
        )
    version = flip7_repo.touch_game(db, code)
    if version is None:
        raise GameNotFoundError(code)
    return _load(db, code, version)


def _finish_write(
    db: Session, before: Flip7GameRead, *, can_undo_restart: bool = False
) -> Flip7GameRead:
    after = _load(db, before.code, before.version, can_undo_restart=can_undo_restart)
    db.commit()
    return after


def _require_player(game: Flip7GameRead, player_id: int) -> Flip7PlayerRead:
    for player in game.players:
        if player.id == player_id:
            return player
    raise PlayerNotFoundError()


def create_game(db: Session) -> Flip7GameRead:
    rate_limit.enforce(
        db,
        _CREATE_LIMIT_KEY,
        _CREATE_LIMIT_BUCKET,
        CREATE_LIMIT_MAX,
        _CREATE_LIMIT_WINDOW,
        "Too many new games have been started. Try again in a while.",
    )
    # Creating is the moment free codes matter, so it does the clearing out.
    flip7_repo.delete_idle_games(db, IDLE_GAME_LIFETIME)
    for _ in range(_CODE_ATTEMPTS):
        code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))
        if flip7_repo.insert_game(db, code):
            db.commit()
            return derive_game(code, 1, [], [])
    raise NoFreeCodeError()


def get_game(db: Session, code: str) -> Flip7GameRead:
    code = code.upper()
    # The version is read before the rows. A write landing in between pairs new
    # rows with the old version, which the next poll replaces; the other order
    # would pair old rows with the new version, and clients would keep them.
    versions = flip7_repo.get_versions(db, code)
    if versions is None:
        raise GameNotFoundError(code)
    version, restarted_version = versions
    return _load(db, code, version, can_undo_restart=restarted_version == version)


def restart_game(db: Session, code: str, seen_version: int) -> Flip7GameRead:
    """Clear the scores and keep the code and players. Allowed at any point, because
    a table that stopped entering scores still knows its game is over.

    Refused unless the caller has seen the latest version, so a second phone asking
    for the same new game cannot wipe the scores already entered in it."""
    game = _open_for_write(db, code.upper())
    # _open_for_write has already bumped the version once.
    if seen_version != game.version - 1:
        raise GameConflictError("The scores just changed. Check them and try again.")
    flip7_repo.save_last_game(db, game.code, game.version)
    flip7_repo.reset_scores(db, game.code)
    return _finish_write(db, game, can_undo_restart=True)


def undo_restart(db: Session, code: str) -> Flip7GameRead:
    """Bring back the scores the last restart cleared, for a new game started by
    mistake. Refused once anything has been written since, which also covers a
    second phone asking for the same undo."""
    game = _open_for_write(db, code.upper())
    versions = flip7_repo.get_versions(db, game.code)
    # _open_for_write has already bumped the version once.
    if versions is None or versions[1] != game.version - 1:
        raise GameConflictError("The game has changed, so the last one can't be brought back.")
    flip7_repo.restore_last_game(db, game.code)
    return _finish_write(db, game)


def add_player(db: Session, code: str, raw_name: str) -> Flip7GameRead:
    name = " ".join(raw_name.split())
    # isprintable also rejects NUL, which Postgres cannot store.
    if not name or not name.isprintable():
        raise PlayerNameError("Enter a name.")
    game = _open_for_write(db, code.upper())
    if game.winner_id is not None:
        raise GameConflictError("This game is over.")
    if len(game.players) >= MAX_PLAYERS:
        raise GameConflictError(f"A game can have at most {MAX_PLAYERS} players.")
    if any(p.name.casefold() == name.casefold() for p in game.players):
        raise GameConflictError(f"{name} is already in this game.")
    flip7_repo.insert_player(db, game.code, name, game.round)
    return _finish_write(db, game)


def remove_player(db: Session, code: str, player_id: int) -> Flip7GameRead:
    game = _open_for_write(db, code.upper())
    _require_player(game, player_id)
    flip7_repo.delete_player(db, player_id)
    return _finish_write(db, game)


def set_score(
    db: Session, code: str, player_id: int, round_number: int, points: int
) -> Flip7GameRead:
    """Enter or correct a score. Idempotent, so a double tap cannot count twice."""
    game = _open_for_write(db, code.upper())
    player = _require_player(game, player_id)
    # The current round can trail the last scored one when an older score was
    # cleared, and those later rounds stay editable.
    if round_number > max(game.round, len(player.scores)):
        raise GameConflictError(f"Round {game.round} isn't finished yet.")
    if game.winner_id is not None and round_number > len(player.scores):
        raise GameConflictError("This game is over.")
    flip7_repo.upsert_score(db, player_id, round_number, points)
    return _finish_write(db, game)


def bust_rest(db: Session, code: str, round_number: int) -> Flip7GameRead:
    """Score 0 for everyone the round is still waiting on. Never overwrites a score.

    The caller names the round so that a double tap, or a second phone, finds it
    already finished and changes nothing instead of busting the next round."""
    game = _open_for_write(db, code.upper())
    if round_number > game.round:
        raise GameConflictError(f"Round {game.round} isn't finished yet.")
    if round_number == game.round:
        for player_id in game.waiting_on:
            flip7_repo.upsert_score(db, player_id, round_number, 0)
    return _finish_write(db, game)


def clear_score(db: Session, code: str, player_id: int, round_number: int) -> Flip7GameRead:
    game = _open_for_write(db, code.upper())
    _require_player(game, player_id)
    flip7_repo.delete_score(db, player_id, round_number)
    return _finish_write(db, game)
