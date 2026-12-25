"""Flip 7: keep the last game's scores so a new game can be undone.

Additive only, so the deployed code is unaffected while this is applied.

Revision ID: c5e1b7d3a942
Revises: f4a7d2c9e618
Create Date: 2026-12-25
"""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "c5e1b7d3a942"
down_revision = "f4a7d2c9e618"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("games", sa.Column("last_game", postgresql.JSONB()), schema="flip7")
    op.add_column("games", sa.Column("restarted_version", sa.Integer()), schema="flip7")


def downgrade() -> None:
    op.drop_column("games", "restarted_version", schema="flip7")
    op.drop_column("games", "last_game", schema="flip7")
