import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app.database import Base
from backend.app.models import Project
from backend.app.story_engine import (
    create_scene,
    create_story,
    get_story,
    update_scene,
    update_story,
)
from backend.app.story_schemas import (
    StoryCreate,
    StorySceneCreate,
    StorySceneUpdate,
    StoryUpdate,
)


@pytest.fixture
def story_db():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    session_factory = sessionmaker(bind=engine, expire_on_commit=False)
    with session_factory() as db:
        project = Project(slug="story-engine-test", name="Story Engine Test")
        db.add(project)
        db.commit()
        story = create_story(
            db,
            StoryCreate(project_id=project.id, title="Original story"),
        )
        yield db, story
    engine.dispose()


def test_story_update_rejects_stale_writer_without_overwriting(story_db):
    db, story = story_db
    updated = update_story(
        db, story["id"], StoryUpdate(expected_version=1, title="New title")
    )
    assert updated["title"] == "New title"
    assert updated["version"] == 2

    with pytest.raises(HTTPException) as stale:
        update_story(
            db, story["id"], StoryUpdate(expected_version=1, title="Stale title")
        )
    assert stale.value.status_code == 409
    assert stale.value.detail["code"] == "story_version_conflict"
    current = get_story(db, story["id"])
    assert current["title"] == "New title"
    assert current["version"] == 2
    assert [item["version"] for item in current["revisions"]] == [2, 1]


def test_scene_update_rejects_stale_writer_without_overwriting(story_db):
    db, story = story_db
    created = create_scene(
        db, story["id"], StorySceneCreate(title="Opening scene")
    )
    scene_id = created["scene"]["id"]

    updated = update_scene(
        db,
        story["id"],
        scene_id,
        StorySceneUpdate(expected_version=1, title="Revised opening"),
    )
    assert updated["scene"]["title"] == "Revised opening"
    assert updated["scene"]["version"] == 2
    assert updated["story_version"] == 3

    with pytest.raises(HTTPException) as stale:
        update_scene(
            db,
            story["id"],
            scene_id,
            StorySceneUpdate(expected_version=1, title="Stale scene"),
        )
    assert stale.value.status_code == 409
    assert stale.value.detail["code"] == "scene_version_conflict"
    current = get_story(db, story["id"])
    assert current["scenes"][0]["title"] == "Revised opening"
    assert current["scenes"][0]["version"] == 2
    assert current["version"] == 3



def test_ai_scene_proposal_apply_claims_story_version_and_is_one_time(story_db):
    import json
    from backend.app.models import StudioTask
    from backend.app.story_generation import apply_story_scene_generation_task
    from backend.app.story_schemas import StorySceneGenerationApply

    db, story = story_db
    proposal = {
        "scenes": [{
            "title": "The signal arrives",
            "slugline": "INT. RADIO ROOM - NIGHT",
            "summary": "A signal interrupts the quiet.",
            "dramatic_purpose": "Introduce the inciting incident.",
            "location_id": None,
            "time_of_day": "night",
            "character_ids": [],
            "conflict": "The signal may expose a secret.",
            "emotional_turn": "Curiosity becomes fear.",
            "beats": ["Listen", "Recognize the voice"],
            "continuity_notes": "",
        }]
    }
    task = StudioTask(
        id="scene-task-0000000000000000000000000000001",
        project_id=story["project_id"],
        task_type="story.generate_scenes",
        status="succeeded",
        payload_json=json.dumps({"story": {"story_id": story["id"], "story_version": 1}}),
        result_json=json.dumps({
            "story_id": story["id"],
            "kind": "story_scenes_proposal",
            "review_required": True,
            "canonical_story_modified": False,
            "proposal": proposal,
        }),
        request_hash="a" * 64,
        idempotency_hash="b" * 64,
    )
    db.add(task)
    db.commit()

    applied = apply_story_scene_generation_task(
        db, story["id"], task.id, StorySceneGenerationApply(expected_version=1)
    )
    assert applied["version"] == 2
    assert applied["scene_count"] == 1
    assert json.loads(db.get(StudioTask, task.id).result_json)["applied_at"]

    with pytest.raises(HTTPException) as stale:
        apply_story_scene_generation_task(
            db, story["id"], task.id, StorySceneGenerationApply(expected_version=1)
        )
    assert stale.value.status_code == 409
    assert stale.value.detail["code"] == "story_scenes_already_applied"
    assert get_story(db, story["id"])["scene_count"] == 1



def test_scene_reorder_claims_story_version_atomically(story_db):
    from backend.app.story_engine import create_scene, reorder_scenes
    from backend.app.story_schemas import StorySceneCreate

    db, story = story_db
    first = create_scene(db, story["id"], StorySceneCreate(title="First"))
    second = create_scene(db, story["id"], StorySceneCreate(title="Second"))
    first_id, second_id = first["scene"]["id"], second["scene"]["id"]

    reordered = reorder_scenes(db, story["id"], 3, [second_id, first_id])
    assert [scene["id"] for scene in reordered["scenes"]] == [second_id, first_id]
    assert reordered["version"] == 4

    with pytest.raises(HTTPException) as stale:
        reorder_scenes(db, story["id"], 3, [first_id, second_id])
    assert stale.value.status_code == 409
    assert stale.value.detail["code"] == "story_version_conflict"
    current = get_story(db, story["id"])
    assert [scene["id"] for scene in current["scenes"]] == [second_id, first_id]
    assert current["version"] == 4
