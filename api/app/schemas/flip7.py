"""DTOs for the Flip 7 scoreboard (mirrored by src/lib/flip7.ts)."""

from pydantic import Field

from app.models.flip7 import MAX_NAME_LENGTH, MAX_ROUND_SCORE
from app.schemas.me import FORBID_EXTRA
from app.schemas.users import CamelModel


class Flip7PlayerRead(CamelModel):
    id: int
    name: str
    # By finished rounds only, so it can trail `total`. Tied players share one.
    place: int
    total: int
    # Index 0 is round 1. None is "not entered", which is not the same as a 0
    # (a bust). Every player's list has the same length: the last round scored.
    scores: list[int | None]


class Flip7GameRead(CamelModel):
    code: str
    version: int
    # The round being scored now.
    round: int
    # Ids of players whose score the current round still needs. Empty once won.
    waiting_on: list[int]
    winner_id: int | None
    # Nothing has changed since a new game cleared the scores, so they can come back.
    can_undo_restart: bool
    # By place; ties in the order they joined.
    players: list[Flip7PlayerRead]


class Flip7PlayerCreate(CamelModel):
    model_config = FORBID_EXTRA

    name: str = Field(max_length=MAX_NAME_LENGTH)


class Flip7Restart(CamelModel):
    model_config = FORBID_EXTRA

    # The version the caller was looking at when they asked.
    version: int


class Flip7ScoreWrite(CamelModel):
    model_config = FORBID_EXTRA

    points: int = Field(ge=0, le=MAX_ROUND_SCORE)
