"""Add first-class project context storage.

The 0001 adoption baseline creates its core tables from current SQLAlchemy
metadata for fresh databases. Older databases already stamped at 0001 do not
rerun that baseline, so this revision adds the column only when it is absent.
"""

from alembic import op
import sqlalchemy as sa


revision = "0021_project_context"
down_revision = "0020_storyboard_foundation"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    existing = {column["name"] for column in sa.inspect(bind).get_columns("projects")}
    if "context_json" not in existing:
        op.add_column(
            "projects",
            sa.Column("context_json", sa.Text(), nullable=False, server_default=sa.text("'{}'")),
        )


def downgrade():
    bind = op.get_bind()
    existing = {column["name"] for column in sa.inspect(bind).get_columns("projects")}
    if "context_json" in existing:
        op.drop_column("projects", "context_json")
