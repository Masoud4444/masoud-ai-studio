import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from backend.app.database import Base, get_db
from backend.app.main import app

@pytest.fixture()
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    TestingSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    Base.metadata.create_all(bind=engine)
    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()
    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()

def test_project_lifecycle_and_versioning(client):
    response = client.post("/api/v1/projects", json={"name": "My First Film", "project_type": "documentary", "settings": {"language": "fa"}})
    assert response.status_code == 201
    project = response.json()
    assert project["slug"] == "my-first-film" and project["version"] == 1
    updated = client.patch(f"/api/v1/projects/{project['id']}", json={"expected_version": 1, "description": "A test project"})
    assert updated.status_code == 200 and updated.json()["version"] == 2
    conflict = client.patch(f"/api/v1/projects/{project['id']}", json={"expected_version": 1, "name": "Lost update"})
    assert conflict.status_code == 409
    archived = client.post(f"/api/v1/projects/{project['id']}/archive")
    assert archived.status_code == 200 and archived.json()["status"] == "archived"
    restored = client.post(f"/api/v1/projects/{project['id']}/restore")
    assert restored.status_code == 200 and restored.json()["status"] == "active"

def test_duplicate_slug_returns_conflict(client):
    assert client.post("/api/v1/projects", json={"name": "Same Name"}).status_code == 201
    assert client.post("/api/v1/projects", json={"name": "Same Name"}).status_code == 409

def test_project_listing_pagination_and_archive_visibility(client):
    created = [
        client.post("/api/v1/projects", json={"name": name}).json()
        for name in ("First Project", "Second Project", "Third Project")
    ]

    first_page = client.get("/api/v1/projects?limit=2&offset=0")
    second_page = client.get("/api/v1/projects?limit=2&offset=2")
    assert first_page.status_code == 200
    assert first_page.json()["total"] == 3
    assert first_page.json()["limit"] == 2
    assert first_page.json()["offset"] == 0
    assert len(first_page.json()["items"]) == 2
    assert second_page.status_code == 200
    assert second_page.json()["total"] == 3
    assert len(second_page.json()["items"]) == 1

    archived_id = created[1]["id"]
    archived = client.post(f"/api/v1/projects/{archived_id}/archive")
    assert archived.status_code == 200

    active_page = client.get("/api/v1/projects?limit=10")
    assert active_page.json()["total"] == 2
    assert archived_id not in {item["id"] for item in active_page.json()["items"]}

    all_projects = client.get("/api/v1/projects?limit=10&include_archived=true")
    assert all_projects.json()["total"] == 3
    archived_item = next(item for item in all_projects.json()["items"] if item["id"] == archived_id)
    assert archived_item["status"] == "archived"

    restored = client.post(f"/api/v1/projects/{archived_id}/restore")
    assert restored.status_code == 200
    assert restored.json()["status"] == "active"
    assert client.get("/api/v1/projects?limit=10").json()["total"] == 3



def test_project_context_round_trip_and_optimistic_versioning(client):
    created = client.post(
        "/api/v1/projects",
        json={
            "name": "Context Project",
            "metadata": {"origin": "commission"},
            "context": {
                "objective": "Create a grounded short film",
                "target_audience": "Adult animation viewers",
                "format": "short_film",
                "genre": "drama",
                "language": "fa",
                "tone": "warm with restrained dark humor",
                "visual_direction": "stylized cinematic 3D",
                "constraints": ["Keep the story local-first", "No unapproved AI changes"],
                "success_criteria": ["A coherent two-minute story"],
                "reference_notes": "Use only rights-cleared references",
            },
        },
    )
    assert created.status_code == 201
    project = created.json()
    assert project["context"]["objective"] == "Create a grounded short film"
    assert project["context"]["constraints"] == [
        "Keep the story local-first",
        "No unapproved AI changes",
    ]
    assert project["metadata"] == {"origin": "commission"}

    updated = client.patch(
        f"/api/v1/projects/{project['id']}",
        json={
            "expected_version": 1,
            "context": {
                "objective": "Produce a reviewable short film",
                "target_audience": "Adult animation viewers",
                "format": "short_film",
                "genre": "drama",
                "language": "fa",
                "tone": "hopeful",
                "visual_direction": "stylized cinematic 3D",
                "constraints": ["Human approval required"],
                "success_criteria": ["Clear emotional arc"],
                "reference_notes": "",
            },
        },
    )
    assert updated.status_code == 200
    assert updated.json()["version"] == 2
    assert updated.json()["context"]["objective"] == "Produce a reviewable short film"
    assert updated.json()["metadata"] == {"origin": "commission"}

    stale = client.patch(
        f"/api/v1/projects/{project['id']}",
        json={"expected_version": 1, "context": {"objective": "Stale overwrite"}},
    )
    assert stale.status_code == 409
    current = client.get(f"/api/v1/projects/{project['id']}").json()
    assert current["context"]["objective"] == "Produce a reviewable short film"


def test_project_context_rejects_unknown_fields_and_excessive_lists(client):
    unknown = client.post(
        "/api/v1/projects",
        json={"name": "Invalid Context", "context": {"unreviewed_secret": "unexpected"}},
    )
    assert unknown.status_code == 422

    excessive = client.post(
        "/api/v1/projects",
        json={"name": "Too Many Constraints", "context": {"constraints": [f"rule {i}" for i in range(21)]}},
    )
    assert excessive.status_code == 422


def test_project_names_must_not_be_blank(client):
    assert client.post("/api/v1/projects", json={"name": "   "}).status_code == 422
    created = client.post("/api/v1/projects", json={"name": "Valid Name"}).json()
    rejected = client.patch(
        f"/api/v1/projects/{created['id']}",
        json={"expected_version": 1, "name": "   "},
    )
    assert rejected.status_code == 422


def test_project_search_is_case_insensitive_and_escapes_like_wildcards(client):
    client.post("/api/v1/projects", json={"name": "100% Ready"})
    client.post("/api/v1/projects", json={"name": "Studio Alpha", "description": "A documentary workspace"})

    percent_match = client.get("/api/v1/projects?search=100%25")
    assert percent_match.status_code == 200
    assert percent_match.json()["total"] == 1
    assert percent_match.json()["items"][0]["name"] == "100% Ready"

    description_match = client.get("/api/v1/projects?search=DOCUMENTARY")
    assert description_match.status_code == 200
    assert description_match.json()["total"] == 1
    assert description_match.json()["items"][0]["name"] == "Studio Alpha"


def test_archive_restore_use_optimistic_versioning_and_are_idempotent(client):
    created = client.post("/api/v1/projects", json={"name": "Versioned lifecycle"})
    assert created.status_code == 201
    project = created.json()

    archived = client.post(
        f"/api/v1/projects/{project['id']}/archive",
        json={"expected_version": project["version"]},
    )
    assert archived.status_code == 200
    assert archived.json()["status"] == "archived"
    assert archived.json()["version"] == 2

    stale_restore = client.post(
        f"/api/v1/projects/{project['id']}/restore",
        json={"expected_version": project["version"]},
    )
    assert stale_restore.status_code == 409
    assert stale_restore.json()["detail"]["code"] == "version_conflict"
    assert stale_restore.json()["detail"]["current_version"] == 2

    restored = client.post(
        f"/api/v1/projects/{project['id']}/restore",
        json={"expected_version": 2},
    )
    assert restored.status_code == 200
    assert restored.json()["status"] == "active"
    assert restored.json()["version"] == 3

    replayed_restore = client.post(
        f"/api/v1/projects/{project['id']}/restore",
        json={"expected_version": 3},
    )
    assert replayed_restore.status_code == 200
    assert replayed_restore.json()["version"] == 3
