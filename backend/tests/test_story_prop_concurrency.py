import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app.database import Base
from backend.app.models import Project, Story
from backend.app.props import PropEdit, PropIn, StoryProp, update_prop


def test_prop_required_text_is_trimmed_and_rejects_whitespace():
    with pytest.raises(ValidationError):
        PropIn(name="   ")
    with pytest.raises(ValidationError):
        PropEdit(
            expected_version=1, name="Valid name", category=" \t ",
        )
    assert PropIn(name="  Silver Key  ", category="  object ").model_dump()["name"] == "Silver Key"


def test_prop_edit_uses_atomic_expected_version_and_preserves_newer_value():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, expire_on_commit=False)
    try:
        with Session() as db:
            project = Project(slug="prop-cas-test", name="Prop CAS Test")
            db.add(project)
            db.flush()
            story = Story(project_id=project.id, title="Prop story")
            db.add(story)
            db.flush()
            prop = StoryProp(
                story_id=story.id,
                name="Silver Key",
                category="object",
                status="active",
            )
            db.add(prop)
            db.commit()

            updated = update_prop(
                story.id,
                prop.id,
                PropEdit(
                    expected_version=1,
                    name="Silver Key Revised",
                    category="object",
                    status="active",
                ),
                db,
            )
            assert updated["version"] == 2
            assert updated["name"] == "Silver Key Revised"

            with pytest.raises(HTTPException) as stale:
                update_prop(
                    story.id,
                    prop.id,
                    PropEdit(
                        expected_version=1,
                        name="Stale key name",
                        category="object",
                        status="active",
                    ),
                    db,
                )
            assert stale.value.status_code == 409
            assert stale.value.detail["code"] == "story_prop_version_conflict"
            current = db.get(StoryProp, prop.id)
            assert current.name == "Silver Key Revised"
            assert current.version == 2
    finally:
        engine.dispose()
