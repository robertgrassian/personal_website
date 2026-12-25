"""Flip 7 scoreboards: public endpoints, joined by a four-letter code.

There is no ``CurrentUser`` here on purpose. People join from their phones at the
table, and the code is the credential: whoever has it can edit every score.

The writes therefore take ``forbid_in_preview`` alone rather than WRITE_GUARDS,
whose rate limit charges an account. The service limits each game's writes and
the site-wide number of new games instead.

Every write answers with the whole game, so the phone that made it is up to date
without a second request.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, status

from app.core.db import DbSession
from app.core.guards import forbid_in_preview
from app.models.flip7 import CODE_LENGTH, MAX_ROUNDS
from app.schemas.flip7 import Flip7GameRead, Flip7PlayerCreate, Flip7Restart, Flip7ScoreWrite
from app.services import flip7 as flip7_service

router = APIRouter(prefix="/flip7/games", tags=["flip7"])

_WRITE = [Depends(forbid_in_preview)]

CodeParam = Annotated[str, Path(pattern=rf"^[A-Za-z]{{{CODE_LENGTH}}}$")]
# The upper bound is bigint's, so an absurd id is a 422 and not a driver error.
PlayerParam = Annotated[int, Path(ge=1, le=2**63 - 1)]
RoundParam = Annotated[int, Path(ge=1, le=MAX_ROUNDS)]


@router.post("", status_code=status.HTTP_201_CREATED, dependencies=_WRITE)
def create_game(db: DbSession) -> Flip7GameRead:
    """Start an empty game under a fresh code. 429 when the site-wide budget is spent."""
    return flip7_service.create_game(db)


@router.get("/{code}")
def read_game(db: DbSession, code: CodeParam) -> Flip7GameRead:
    """The scoreboard. Polled by every open phone. 404 for an unknown code."""
    return flip7_service.get_game(db, code)


@router.post("/{code}/restart", dependencies=_WRITE)
def restart_game(db: DbSession, code: CodeParam, payload: Flip7Restart) -> Flip7GameRead:
    """New game, same code and players. 409 when `version` is not the latest."""
    return flip7_service.restart_game(db, code, payload.version)


@router.post("/{code}/undo-restart", dependencies=_WRITE)
def undo_restart(db: DbSession, code: CodeParam) -> Flip7GameRead:
    """Bring back the scores a restart cleared. 409 once the game has changed since."""
    return flip7_service.undo_restart(db, code)


@router.post("/{code}/players", status_code=status.HTTP_201_CREATED, dependencies=_WRITE)
def add_player(db: DbSession, code: CodeParam, payload: Flip7PlayerCreate) -> Flip7GameRead:
    """409 when the name is taken, the game is full, or it is over."""
    return flip7_service.add_player(db, code, payload.name)


@router.delete("/{code}/players/{player_id}", dependencies=_WRITE)
def remove_player(db: DbSession, code: CodeParam, player_id: PlayerParam) -> Flip7GameRead:
    """Remove a player and their scores."""
    return flip7_service.remove_player(db, code, player_id)


@router.put("/{code}/players/{player_id}/scores/{round}", dependencies=_WRITE)
def set_score(
    db: DbSession,
    code: CodeParam,
    player_id: PlayerParam,
    round: RoundParam,
    payload: Flip7ScoreWrite,
) -> Flip7GameRead:
    """Enter or correct one round's score. 409 for a round not reached yet."""
    return flip7_service.set_score(db, code, player_id, round, payload.points)


@router.post("/{code}/rounds/{round}/bust-rest", dependencies=_WRITE)
def bust_rest(db: DbSession, code: CodeParam, round: RoundParam) -> Flip7GameRead:
    """Score 0 for everyone without a score this round. 409 for a round not reached yet."""
    return flip7_service.bust_rest(db, code, round)


@router.delete("/{code}/players/{player_id}/scores/{round}", dependencies=_WRITE)
def clear_score(
    db: DbSession, code: CodeParam, player_id: PlayerParam, round: RoundParam
) -> Flip7GameRead:
    """Un-enter a score, for one put against the wrong player."""
    return flip7_service.clear_score(db, code, player_id, round)
