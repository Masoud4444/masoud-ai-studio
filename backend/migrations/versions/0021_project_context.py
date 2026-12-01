"""Add first-class project context storage."""

from alembic import op
import sqlalchemy as sa

revision = "0021_project_context"
down_revision = "0020_storyboard_foundation"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "projects",
        sa.Column("context_json", sa.Text(), nullable=False, server_default=sa.text("'{}'")),
    )


def downgrade():
    op.drop_column("projects", "context_json")
