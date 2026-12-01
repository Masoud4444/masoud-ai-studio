from types import SimpleNamespace

from backend.app.continuity import _timeline_cycle_details


def test_timeline_cycle_details_returns_scene_and_relation_evidence():
    events = [
        SimpleNamespace(id="event-a", scene_id="scene-a", title="Arrival", active=True),
        SimpleNamespace(id="event-b", scene_id="scene-b", title="Departure", active=True),
        SimpleNamespace(id="event-c", scene_id="scene-c", title="Aftermath", active=True),
    ]
    relations = [
        SimpleNamespace(before_event_id="event-a", after_event_id="event-b"),
        SimpleNamespace(before_event_id="event-b", after_event_id="event-a"),
        SimpleNamespace(before_event_id="event-b", after_event_id="event-c"),
    ]

    details = _timeline_cycle_details(events, relations)

    assert details is not None
    assert details["event_ids"] == ["event-a", "event-b"]
    assert details["scene_ids"] == ["scene-a", "scene-b"]
    assert len(details["relations"]) == 2


def test_timeline_cycle_details_ignores_inactive_or_disconnected_events():
    events = [
        SimpleNamespace(id="event-a", scene_id="scene-a", title="A", active=True),
        SimpleNamespace(id="event-b", scene_id="scene-b", title="B", active=True),
        SimpleNamespace(id="event-c", scene_id="scene-c", title="C", active=False),
    ]
    relations = [
        SimpleNamespace(before_event_id="event-a", after_event_id="event-b"),
        SimpleNamespace(before_event_id="event-b", after_event_id="event-c"),
    ]

    assert _timeline_cycle_details(events, relations) is None


def test_timeline_cycle_details_excludes_events_downstream_of_cycle():
    events = [
        SimpleNamespace(id="event-a", scene_id="scene-a", title="A", active=True),
        SimpleNamespace(id="event-b", scene_id="scene-b", title="B", active=True),
        SimpleNamespace(id="event-c", scene_id="scene-c", title="C", active=True),
        SimpleNamespace(id="event-d", scene_id="scene-d", title="D", active=True),
    ]
    relations = [
        SimpleNamespace(before_event_id="event-a", after_event_id="event-b"),
        SimpleNamespace(before_event_id="event-b", after_event_id="event-a"),
        SimpleNamespace(before_event_id="event-b", after_event_id="event-c"),
        SimpleNamespace(before_event_id="event-c", after_event_id="event-d"),
    ]

    details = _timeline_cycle_details(events, relations)

    assert details is not None
    assert details["event_ids"] == ["event-a", "event-b"]
    assert details["scene_ids"] == ["scene-a", "scene-b"]
    assert len(details["relations"]) == 2


def test_prop_fact_uses_canonical_registry_name():
    from backend.app.continuity import _prop_subject_label

    class FakeDB:
        def get(self, model, item_id):
            return SimpleNamespace(id=item_id, story_id="story-1", name="The Silver Key")

    assert _prop_subject_label(FakeDB(), "story-1", "prop-1", "untrusted label") == "The Silver Key"


def test_prop_fact_rejects_reference_from_another_story():
    import pytest
    from fastapi import HTTPException
    from backend.app.continuity import _prop_subject_label

    class FakeDB:
        def get(self, model, item_id):
            return SimpleNamespace(id=item_id, story_id="story-2", name="Foreign prop")

    with pytest.raises(HTTPException) as error:
        _prop_subject_label(FakeDB(), "story-1", "prop-2", "Foreign prop")

    assert error.value.status_code == 404
    assert error.value.detail["code"] == "story_prop_not_found"


def test_timeline_cycle_details_excludes_bridges_between_distinct_cycles():
    events = [
        SimpleNamespace(id=event_id, scene_id=f"scene-{event_id}", title=event_id, active=True)
        for event_id in ("a", "b", "c", "d")
    ]
    relations = [
        SimpleNamespace(before_event_id="a", after_event_id="b"),
        SimpleNamespace(before_event_id="b", after_event_id="a"),
        SimpleNamespace(before_event_id="b", after_event_id="c"),
        SimpleNamespace(before_event_id="c", after_event_id="d"),
        SimpleNamespace(before_event_id="d", after_event_id="c"),
    ]

    details = _timeline_cycle_details(events, relations)

    assert details is not None
    assert details["event_ids"] == ["a", "b", "c", "d"]
    assert details["relations"] == [
        {"before_event_id": "a", "after_event_id": "b"},
        {"before_event_id": "b", "after_event_id": "a"},
        {"before_event_id": "c", "after_event_id": "d"},
        {"before_event_id": "d", "after_event_id": "c"},
    ]


def test_timeline_cycle_details_handles_timelines_beyond_recursion_limit():
    event_ids = [f"event-{index:04d}" for index in range(1300)]
    events = [
        SimpleNamespace(id=event_id, scene_id=None, title=event_id, active=True)
        for event_id in event_ids
    ]
    relations = [
        SimpleNamespace(before_event_id=event_ids[index], after_event_id=event_ids[index + 1])
        for index in range(len(event_ids) - 1)
    ]
    relations.append(
        SimpleNamespace(before_event_id=event_ids[-1], after_event_id=event_ids[0])
    )

    details = _timeline_cycle_details(events, relations)

    assert details is not None
    assert details["event_ids"] == event_ids
    assert len(details["relations"]) == len(event_ids)



def test_timeline_event_inputs_reject_whitespace_only_required_text():
    import pytest
    from pydantic import ValidationError
    from backend.app.timeline import TimelineEventIn, TimelineEventEdit

    with pytest.raises(ValidationError):
        TimelineEventIn(title="   ")
    with pytest.raises(ValidationError):
        TimelineEventIn(title="Valid title", event_type=" \t ")
    with pytest.raises(ValidationError):
        TimelineEventEdit(expected_version=1, title="  ")


def test_timeline_event_inputs_trim_required_text():
    from backend.app.timeline import TimelineEventIn, TimelineEventEdit

    created = TimelineEventIn(title="  Arrival  ", event_type="  STORY_EVENT ")
    edited = TimelineEventEdit(expected_version=1, title="  Departure  ")

    assert created.title == "Arrival"
    assert created.event_type == "STORY_EVENT"
    assert edited.title == "Departure"



def test_continuity_fact_update_uses_atomic_expected_version():
    import pytest
    from fastapi import HTTPException
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy.pool import StaticPool

    from backend.app.database import Base
    from backend.app.models import Project, Story, StoryScene
    from backend.app.continuity import ContinuityFact, FactEdit, update_fact

    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, expire_on_commit=False)
    try:
        with Session() as db:
            project = Project(slug="continuity-cas-test", name="Continuity CAS Test")
            db.add(project)
            db.flush()
            story = Story(project_id=project.id, title="Continuity story")
            db.add(story)
            db.flush()
            scene = StoryScene(story_id=story.id, position=1, title="Opening")
            db.add(scene)
            db.flush()
            fact = ContinuityFact(
                story_id=story.id, scene_id=scene.id, subject_type="character",
                subject_label="Mira", attribute="coat", value="burgundy",
            )
            db.add(fact)
            db.commit()

            updated = update_fact(
                story.id, fact.id,
                FactEdit(expected_version=1, value="teal"),
                db,
            )
            assert updated["value"] == "teal"
            assert updated["version"] == 2

            with pytest.raises(HTTPException) as stale:
                update_fact(
                    story.id, fact.id,
                    FactEdit(expected_version=1, value="red"),
                    db,
                )
            assert stale.value.status_code == 409
            assert stale.value.detail["code"] == "continuity_fact_version_conflict"
            current = db.get(ContinuityFact, fact.id)
            assert current.value == "teal"
            assert current.version == 2
    finally:
        engine.dispose()



def test_continuity_fact_required_text_is_trimmed_and_rejects_whitespace():
    import pytest
    from pydantic import ValidationError
    from backend.app.continuity import FactEdit, FactIn

    with pytest.raises(ValidationError):
        FactIn(
            scene_id="s" * 36, subject_type="character", subject_label="Mira",
            attribute="coat", value="   ",
        )
    with pytest.raises(ValidationError):
        FactEdit(expected_version=1, value=" \t ")

    fact = FactIn(
        scene_id="s" * 36, subject_type="character", subject_label=" Mira ",
        attribute=" coat ", value=" burgundy ",
    )
    assert fact.subject_label == "Mira"
    assert fact.attribute == "coat"
    assert fact.value == "burgundy"
