from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from backend.app.storyboard_schemas import StoryboardShotCreate, StoryboardShotUpdate
from backend.app.storyboard_engine import _validate_evidence


def _shot_payload(**overrides):
    values = {
        "scene_id": "00000000-0000-0000-0000-000000000001",
        "title": "Doorway reveal",
        "source_excerpt": "Mira opens the door.",
    }
    values.update(overrides)
    return values


def test_storyboard_shot_requires_screenplay_evidence():
    with pytest.raises(ValidationError):
        StoryboardShotCreate.model_validate({"scene_id": "x" * 36, "title": "Unsupported shot"})


def test_storyboard_source_offsets_must_be_supplied_as_a_pair():
    with pytest.raises(ValidationError):
        StoryboardShotCreate.model_validate(_shot_payload(source_start=0))


def test_storyboard_source_range_cannot_be_reversed():
    with pytest.raises(ValidationError):
        StoryboardShotCreate.model_validate(_shot_payload(source_start=12, source_end=4))


def test_storyboard_evidence_must_match_exact_scene_text():
    payload = StoryboardShotCreate.model_validate(_shot_payload())
    scene = SimpleNamespace(body="Mira opens the door. A light flickers.", summary=None, beats_json="[]")
    _validate_evidence(scene, payload.source_excerpt, payload.source_start, payload.source_end)


def test_storyboard_rejects_invented_or_untraceable_evidence():
    payload = StoryboardShotCreate.model_validate(_shot_payload(source_excerpt="Mira flies into space."))
    scene = SimpleNamespace(body="Mira opens the door.", summary=None, beats_json="[]")
    with pytest.raises(HTTPException) as exc:
        _validate_evidence(scene, payload.source_excerpt, payload.source_start, payload.source_end)
    assert exc.value.status_code == 422
    assert exc.value.detail["code"] == "source_excerpt_not_found_in_scene"


def test_storyboard_offset_range_must_match_exact_excerpt():
    payload = StoryboardShotCreate.model_validate(_shot_payload(source_start=0, source_end=5))
    scene = SimpleNamespace(body="Mira opens the door.", summary=None, beats_json="[]")
    with pytest.raises(HTTPException) as exc:
        _validate_evidence(scene, payload.source_excerpt, payload.source_start, payload.source_end)
    assert exc.value.status_code == 422
    assert exc.value.detail["code"] == "source_excerpt_does_not_match_scene_range"


def test_storyboard_shot_update_requires_optimistic_version():
    with pytest.raises(ValidationError):
        StoryboardShotUpdate.model_validate({"title": "Updated shot"})



def test_storyboard_titles_are_trimmed_and_reject_whitespace():
    with pytest.raises(ValidationError):
        StoryboardShotCreate.model_validate(_shot_payload(title="  "))
    with pytest.raises(ValidationError):
        StoryboardShotUpdate(expected_version=1, title=" \t ")

    created = StoryboardShotCreate.model_validate(_shot_payload(title="  Close-up  "))
    updated = StoryboardShotUpdate(expected_version=1, title="  Wide shot  ")
    assert created.title == "Close-up"
    assert updated.title == "Wide shot"


def test_storyboard_shot_update_rejects_stale_writer_without_overwriting():
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy.pool import StaticPool
    from backend.app.database import Base
    from backend.app.models import Project, Story, StoryScene, StoryboardShot
    from backend.app.storyboard_engine import update_shot

    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, expire_on_commit=False)
    try:
        with Session() as db:
            project = Project(slug="storyboard-cas-test", name="Storyboard CAS Test")
            db.add(project)
            db.flush()
            story = Story(project_id=project.id, title="Storyboard story")
            db.add(story)
            db.flush()
            scene = StoryScene(story_id=story.id, position=1, title="Opening", body="Mira opens the door.")
            db.add(scene)
            db.flush()
            shot = StoryboardShot(
                story_id=story.id, scene_id=scene.id, position=1,
                title="Doorway reveal", source_excerpt="Mira opens the door.",
            )
            db.add(shot)
            db.commit()

            updated = update_shot(
                db, story.id, shot.id,
                StoryboardShotUpdate(expected_version=1, title="Revised doorway"),
            )
            assert updated["title"] == "Revised doorway"
            assert updated["version"] == 2

            with pytest.raises(HTTPException) as stale:
                update_shot(
                    db, story.id, shot.id,
                    StoryboardShotUpdate(expected_version=1, title="Stale overwrite"),
                )
            assert stale.value.status_code == 409
            assert stale.value.detail["code"] == "storyboard_shot_version_conflict"
            current = db.get(StoryboardShot, shot.id)
            assert current.title == "Revised doorway"
            assert current.version == 2
    finally:
        engine.dispose()


def test_storyboard_take_library_record_is_project_and_shot_scoped():
    from backend.app.storyboard_engine import _create_take_library_record

    class FakeDB:
        def scalar(self, _query):
            return 2
        def add(self, record):
            self.record = record

    story = SimpleNamespace(id="story-1", project_id="project-1")
    shot = SimpleNamespace(id="shot-1", title="Wide shot")
    take = SimpleNamespace(
        id="take-3", asset_id="asset-1", take_number=3, prompt_snapshot="A wide view",
        engine_key="manual", engine_job_id=None, asset_sha256="c" * 64,
        generation_metadata_json='{"seed":123}',
    )
    db = FakeDB()
    record = _create_take_library_record(db, story, shot, take)
    assert record is db.record
    assert record.revision == 3 and record.status == "draft"
    assert record.owner_type == "shot" and record.owner_id == "shot-1"
    assert record.story_id == "story-1" and record.project_id == "project-1"
    assert '"take_id":"take-3"' in record.provenance_json
