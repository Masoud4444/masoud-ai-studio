"""Add creative asset dependency graph for downstream review invalidation."""
from alembic import op
import sqlalchemy as sa

revision = "0024_creative_asset_dependencies"
down_revision = "0023_creative_asset_lifecycle"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "creative_asset_dependencies",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("project_id", sa.String(36), sa.ForeignKey("projects.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("source_record_id", sa.String(36), sa.ForeignKey("creative_asset_records.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("dependent_record_id", sa.String(36), sa.ForeignKey("creative_asset_records.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("relationship_type", sa.String(40), nullable=False, server_default="derived_from"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("source_record_id", "dependent_record_id", name="uq_creative_asset_dependency"),
    )
    op.create_index("ix_creative_asset_dependencies_project_id", "creative_asset_dependencies", ["project_id"])
    op.create_index("ix_creative_asset_dependency_project_source", "creative_asset_dependencies", ["project_id", "source_record_id"])
    op.create_index("ix_creative_asset_dependency_project_dependent", "creative_asset_dependencies", ["project_id", "dependent_record_id"])


def downgrade():
    op.drop_index("ix_creative_asset_dependency_project_dependent", table_name="creative_asset_dependencies")
    op.drop_index("ix_creative_asset_dependency_project_source", table_name="creative_asset_dependencies")
    op.drop_index("ix_creative_asset_dependencies_project_id", table_name="creative_asset_dependencies")
    op.drop_table("creative_asset_dependencies")
