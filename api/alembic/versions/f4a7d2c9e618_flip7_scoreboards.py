"""Flip 7 scoreboards: games joined by a four-letter code, players, scores.

In a schema of their own, apart from the game library's tables in public.

Additive only, so the deployed code is unaffected while this is applied.

Revision ID: f4a7d2c9e618
Revises: b8d4f1a2c6e3
Create Date: 2026-12-23
"""

import sqlalchemy as sa

from alembic import op

revision = "f4a7d2c9e618"
down_revision = "b8d4f1a2c6e3"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE SCHEMA flip7")

    # CHECK bodies spelled out rather than imported from the model, and names
    # wrapped in op.f(): both for the reasons recorded in e2b6c9a4d117.
    op.create_table(
        "games",
        sa.Column("code", sa.Text(), nullable=False),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "write_window_start",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("write_count", sa.Integer(), server_default="0", nullable=False),
        sa.PrimaryKeyConstraint("code", name="pk_games"),
        sa.CheckConstraint(
            "code ~ '^[BCDFGHJKLMNPQRSTVWXZ]{4}$'", name=op.f("ck_games_code_format")
        ),
        schema="flip7",
    )
    op.create_index("ix_flip7_games_updated_at", "games", ["updated_at"], schema="flip7")

    op.create_table(
        "players",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), nullable=False),
        sa.Column("game_code", sa.Text(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("first_round", sa.SmallInteger(), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_players"),
        sa.ForeignKeyConstraint(
            ["game_code"],
            ["flip7.games.code"],
            name="fk_players_game_code_games",
            ondelete="CASCADE",
        ),
        sa.CheckConstraint(
            "char_length(name) BETWEEN 1 AND 20", name=op.f("ck_players_name_length")
        ),
        schema="flip7",
    )
    op.create_index("ix_flip7_players_game_code", "players", ["game_code"], schema="flip7")

    op.create_table(
        "scores",
        sa.Column("player_id", sa.BigInteger(), nullable=False),
        sa.Column("round", sa.SmallInteger(), nullable=False),
        sa.Column("points", sa.SmallInteger(), nullable=False),
        sa.PrimaryKeyConstraint("player_id", "round", name="pk_scores"),
        sa.ForeignKeyConstraint(
            ["player_id"],
            ["flip7.players.id"],
            name="fk_scores_player_id_players",
            ondelete="CASCADE",
        ),
        sa.CheckConstraint("round BETWEEN 1 AND 100", name=op.f("ck_scores_round_range")),
        sa.CheckConstraint("points BETWEEN 0 AND 171", name=op.f("ck_scores_points_range")),
        schema="flip7",
    )


def downgrade() -> None:
    op.drop_table("scores", schema="flip7")
    op.drop_table("players", schema="flip7")
    op.drop_table("games", schema="flip7")
    op.execute("DROP SCHEMA flip7")
