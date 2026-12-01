import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app.database import Base, get_db
from backend.app.main import app
from backend.app.models import Project, Story, StoryScene


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client, factory
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def seed_story(factory, suffix: str):
    db = factory()
    try:
        project = Project(slug=f"bible-{suffix}", name=f"Bible {suffix}")
        db.add(project)
        db.flush()
        story = Story(project_id=project.id, title=f"Story {suffix}")
        db.add(story)
        db.flush()
        scene = StoryScene(story_id=story.id, position=1, title="Opening")
        db.add(scene)
        db.commit()
        return story.id, scene.id
    finally:
        db.close()


def test_character_bible_versions_and_revision_snapshots(client):
    http, factory = client
    story_id, _ = seed_story(factory, "versioned")

    created = http.post(
        f"/api/v1/stories/{story_id}/characters",
        json={"name": "  Mina  ", "role": "  lead  "},
    )
    assert created.status_code == 201
    character = created.json()
    assert character["name"] == "Mina"
    assert character["role"] == "lead"
    assert character["version"] == 1

    updated = http.patch(
        f"/api/v1/stories/{story_id}/characters/{character['id']}",
        json={"expected_version": 1, "name": "Mina Rahimi", "role": "lead"},
    )
    assert updated.status_code == 200
    assert updated.json()["version"] == 2

    stale = http.patch(
        f"/api/v1/stories/{story_id}/characters/{character['id']}",
        json={"expected_version": 1, "name": "Stale edit", "role": "lead"},
    )
    assert stale.status_code == 409
    assert stale.json()["detail"]["code"] == "character_version_conflict"

    bible = http.get(f"/api/v1/stories/{story_id}/bible")
    assert bible.status_code == 200
    assert bible.json()["characters"][0]["name"] == "Mina Rahimi"
    assert [item["version"] for item in bible.json()["revisions"]] == [2, 1]


def test_character_relationships_and_scene_links_are_story_scoped(client):
    http, factory = client
    story_a, scene_a = seed_story(factory, "alpha")
    story_b, scene_b = seed_story(factory, "beta")
    char_a = http.post(f"/api/v1/stories/{story_a}/characters", json={"name": "A"}).json()
    char_b = http.post(f"/api/v1/stories/{story_b}/characters", json={"name": "B"}).json()

    foreign_relationship = http.post(
        f"/api/v1/stories/{story_a}/relationships",
        json={"source_id": char_a["id"], "target_id": char_b["id"], "kind": "sibling"},
    )
    assert foreign_relationship.status_code == 404
    assert foreign_relationship.json()["detail"]["code"] == "bible_item_not_found"

    foreign_scene = http.post(
        f"/api/v1/stories/{story_b}/scenes/{scene_b}/characters",
        json={"character_id": char_a["id"]},
    )
    assert foreign_scene.status_code == 404

    attached = http.post(
        f"/api/v1/stories/{story_a}/scenes/{scene_a}/characters",
        json={"character_id": char_a["id"], "presence_type": "  present  "},
    )
    assert attached.status_code == 201
    assert attached.json()["presence_type"] == "present"


def test_character_world_rejects_whitespace_only_required_fields(client):
    http, factory = client
    story_id, _ = seed_story(factory, "validation")

    character = http.post(
        f"/api/v1/stories/{story_id}/characters",
        json={"name": "   "},
    )
    location = http.post(
        f"/api/v1/stories/{story_id}/locations",
        json={"name": "   "},
    )
    rule = http.post(
        f"/api/v1/stories/{story_id}/rules",
        json={"category": "   ", "statement": "Must remain consistent"},
    )
    assert character.status_code == 422
    assert location.status_code == 422
    assert rule.status_code == 422



def test_world_location_updates_are_versioned_and_stale_writes_are_rejected(client):
    http, factory = client
    story_id, _ = seed_story(factory, "location-version")
    created = http.post(
        f"/api/v1/stories/{story_id}/locations",
        json={"name": "  Old Bazaar  ", "location_type": "  district  "},
    )
    assert created.status_code == 201
    location = created.json()
    assert location["name"] == "Old Bazaar"
    assert location["location_type"] == "district"
    assert location["version"] == 1

    updated = http.patch(
        f"/api/v1/stories/{story_id}/locations/{location['id']}",
        json={"expected_version": 1, "name": "Grand Bazaar", "location_type": "district"},
    )
    assert updated.status_code == 200
    assert updated.json()["version"] == 2

    stale = http.patch(
        f"/api/v1/stories/{story_id}/locations/{location['id']}",
        json={"expected_version": 1, "name": "Stale location", "location_type": "district"},
    )
    assert stale.status_code == 409
    assert stale.json()["detail"]["code"] == "location_version_conflict"
    bible = http.get(f"/api/v1/stories/{story_id}/bible")
    assert bible.json()["locations"][0]["name"] == "Grand Bazaar"
