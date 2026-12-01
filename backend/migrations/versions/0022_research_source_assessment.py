"""Add versioned human-reviewed Research Vault source assessments.

The 0001 adoption baseline creates core tables from current SQLAlchemy metadata
for fresh databases. Previously stamped databases receive these columns here.
"""

from alembic import op
import sqlalchemy as sa


revision = "0022_research_source_assessment"
down_revision = "0021_project_context"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    existing = {column["name"] for column in sa.inspect(bind).get_columns("research_sources")}
    if "assessment_json" not in existing:
        op.add_column(
            "research_sources",
            sa.Column("assessment_json", sa.Text(), nullable=False, server_default=sa.text("'{}'")),
        )
    if "assessment_version" not in existing:
        op.add_column(
            "research_sources",
            sa.Column("assessment_version", sa.Integer(), nullable=False, server_default="0"),
        )


def downgrade():
    bind = op.get_bind()
    existing = {column["name"] for column in sa.inspect(bind).get_columns("research_sources")}
    if "assessment_version" in existing:
        op.drop_column("research_sources", "assessment_version")
    if "assessment_json" in existing:
        op.drop_column("research_sources", "assessment_json")
