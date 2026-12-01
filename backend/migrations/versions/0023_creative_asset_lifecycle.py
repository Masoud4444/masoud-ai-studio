"""Add typed, versioned semantic links for project creative assets."""
from alembic import op
import sqlalchemy as sa
revision = "0023_creative_asset_lifecycle"
down_revision = "0022_research_source_assessment"
branch_labels = None
depends_on = None

def upgrade():
    op.create_table("creative_asset_records",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("project_id", sa.String(36), sa.ForeignKey("projects.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("asset_id", sa.String(36), sa.ForeignKey("assets.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("story_id", sa.String(36), sa.ForeignKey("stories.id", ondelete="RESTRICT"), nullable=True),
        sa.Column("owner_type", sa.String(24), nullable=False), sa.Column("owner_id", sa.String(36), nullable=False),
        sa.Column("category", sa.String(80), nullable=False), sa.Column("title", sa.String(240), nullable=False),
        sa.Column("description", sa.Text(), nullable=True), sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="draft"),
        sa.Column("prompt_snapshot", sa.Text(), nullable=True),
        sa.Column("provenance_json", sa.Text(), nullable=False, server_default="{}"),
        sa.Column("review_note", sa.Text(), nullable=True),
        sa.Column("supersedes_id", sa.String(36), sa.ForeignKey("creative_asset_records.id", ondelete="RESTRICT"), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("project_id", "owner_type", "owner_id", "category", "revision",
                            name="uq_creative_asset_family_revision"))
    op.create_index("ix_creative_asset_records_project_id", "creative_asset_records", ["project_id"])
    op.create_index("ix_creative_asset_records_asset_id", "creative_asset_records", ["asset_id"])
    op.create_index("ix_creative_asset_records_story_id", "creative_asset_records", ["story_id"])
    op.create_index("ix_creative_asset_records_status", "creative_asset_records", ["status"])
    op.create_index("ix_creative_asset_project_owner", "creative_asset_records", ["project_id", "owner_type", "owner_id"])
    op.create_index("uq_creative_asset_current_approval", "creative_asset_records",
        ["project_id", "owner_type", "owner_id", "category"], unique=True,
        sqlite_where=sa.text("status = 'approved'"))
    op.create_table("creative_asset_review_events",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("record_id", sa.String(36), sa.ForeignKey("creative_asset_records.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("from_status", sa.String(16), nullable=False), sa.Column("to_status", sa.String(16), nullable=False),
        sa.Column("review_note", sa.Text(), nullable=True), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
    op.create_index("ix_creative_asset_review_events_record_id", "creative_asset_review_events", ["record_id"])

def downgrade():
    op.drop_index("ix_creative_asset_review_events_record_id", table_name="creative_asset_review_events")
    op.drop_table("creative_asset_review_events")
    for name in ("uq_creative_asset_current_approval", "ix_creative_asset_project_owner",
                 "ix_creative_asset_records_status", "ix_creative_asset_records_story_id",
                 "ix_creative_asset_records_asset_id", "ix_creative_asset_records_project_id"):
        op.drop_index(name, table_name="creative_asset_records")
    op.drop_table("creative_asset_records")
