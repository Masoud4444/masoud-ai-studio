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
