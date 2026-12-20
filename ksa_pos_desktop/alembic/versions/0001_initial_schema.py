"""Initial normalized commercial schema migration.

Revision ID: 0001_initial_schema
Revises: None
Create Date: 2026-12-14
"""
from alembic import op
from pos_app.database.engine import Base
from pos_app.database import models  # noqa: F401

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    Base.metadata.create_all(bind=bind)


def downgrade() -> None:
    bind = op.get_bind()
    Base.metadata.drop_all(bind=bind)
