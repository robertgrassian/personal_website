"""A shared Flip 7 scoreboard: a game, its players, and one score per player per round.

Nothing here belongs to an account. The four-letter code is the whole
credential, so anyone holding it can read and edit that game.

Scores are rows rather than one JSON document on the game because every phone at
the table writes at once: two people entering different scores touch different
rows, where a shared document would have the second save erase the first.
"""

from datetime import datetime
from typing import Any

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Identity,
    Integer,
    SmallInteger,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base

# Its own Postgres schema, apart from the game library's tables in public. This is
# grouping, not a security boundary: the API connects to both as one role.
SCHEMA = "flip7"

# No vowels, so a random code cannot spell a word, and no Y for the same reason.
# That also drops I and O, the letters misread as 1 and 0. 20^4 = 160,000 codes.
CODE_ALPHABET = "BCDFGHJKLMNPQRSTVWXZ"
CODE_LENGTH = 4

MAX_NAME_LENGTH = 20
MAX_ROUNDS = 100
# The most one round can pay: the seven highest numbers (12 down to 6) are 63,
# doubled by the x2 card, plus the 30 points of + cards, plus 15 for flipping seven.
MAX_ROUND_SCORE = 171

CODE_CHECK_SQL = f"code ~ '^[{CODE_ALPHABET}]{{{CODE_LENGTH}}}$'"
NAME_CHECK_SQL = f"char_length(name) BETWEEN 1 AND {MAX_NAME_LENGTH}"
ROUND_CHECK_SQL = f"round BETWEEN 1 AND {MAX_ROUNDS}"
POINTS_CHECK_SQL = f"points BETWEEN 0 AND {MAX_ROUND_SCORE}"


class Flip7Game(Base):
    __tablename__ = "games"

    code: Mapped[str] = mapped_column(Text, primary_key=True)
    # Bumped by every write. A phone polls while it also saves, so responses can
    # arrive out of order; the client keeps whichever has the higher version.
    version: Mapped[int] = mapped_column(Integer, server_default="1")
    # Moved by every write. Idle games are deleted by this, so it is indexed.
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )
    # Fixed-window write counter. Kept here rather than in rate_limits so that it
    # is deleted with the game.
    write_window_start: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    write_count: Mapped[int] = mapped_column(Integer, server_default="0")
    # What the last restart cleared, and the version it left the game at. The restart
    # can be undone only while `version` still equals that, so any later write ends
    # the offer without having to know about it. JSON is safe here, unlike for live
    # scores, because it is written once and never edited.
    last_game: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    restarted_version: Mapped[int | None] = mapped_column(Integer)

    __table_args__ = (CheckConstraint(CODE_CHECK_SQL, name="code_format"), {"schema": SCHEMA})


class Flip7Player(Base):
    __tablename__ = "players"

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=True), primary_key=True)
    game_code: Mapped[str] = mapped_column(
        ForeignKey(f"{SCHEMA}.games.code", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(Text)
    # The round in progress when they joined. Earlier rounds do not wait for them.
    first_round: Mapped[int] = mapped_column(SmallInteger)

    __table_args__ = (CheckConstraint(NAME_CHECK_SQL, name="name_length"), {"schema": SCHEMA})


class Flip7Score(Base):
    __tablename__ = "scores"

    player_id: Mapped[int] = mapped_column(
        ForeignKey(f"{SCHEMA}.players.id", ondelete="CASCADE"), primary_key=True
    )
    round: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    points: Mapped[int] = mapped_column(SmallInteger)

    __table_args__ = (
        CheckConstraint(ROUND_CHECK_SQL, name="round_range"),
        CheckConstraint(POINTS_CHECK_SQL, name="points_range"),
        {"schema": SCHEMA},
    )
