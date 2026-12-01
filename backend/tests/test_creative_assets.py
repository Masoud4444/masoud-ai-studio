from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from backend.app.database import Base, get_db
from backend.app.main import app
from backend.app.models import Asset, ProjectAsset

def client_fixture():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    Base.metadata.create_all(bind=engine)
    def override():
        db = factory()
        try: yield db
        finally: db.close()
    app.dependency_overrides[get_db] = override
    http = TestClient(app)
    http.factory = factory
    return http, engine

def seed(http, suffix="x"):
    project = http.post("/api/v1/projects", json={"name": f"Creative {suffix}"}).json()
    story = http.post("/api/v1/stories", json={"project_id": project["id"], "title": f"Story {suffix}"}).json()
    character = http.post(f"/api/v1/stories/{story['id']}/characters", json={"name": "Mina", "role": "lead"}).json()
    db = http.factory()
    asset = Asset(sha256=suffix[0] * 64, size_bytes=5, mime_type="image/png", storage_key=f"blobs/{suffix}")
    db.add(asset); db.flush()
    db.add(ProjectAsset(project_id=project["id"], asset_id=asset.id, original_filename="sheet.png")); db.commit()
    db.close()
    return project, character, asset.id

def make_record(http, project, character, asset_id):
    return http.post(f"/api/v1/projects/{project['id']}/creative-assets", json={
        "asset_id": asset_id, "owner_type": "character", "owner_id": character["id"],
        "category": "master_sheet", "provenance": {"source": "upload"}})

def test_character_sheet_revision_approval_and_supersession():
    http, engine = client_fixture()
    try:
        project, character, asset_id = seed(http)
        first = make_record(http, project, character, asset_id)
        assert first.status_code == 201 and first.json()["revision"] == 1
        rid = first.json()["id"]
        assert http.post(f"/api/v1/projects/{project['id']}/creative-assets/{rid}/review",
            json={"expected_version": 1, "status": "in_review"}).status_code == 200
        approved = http.post(f"/api/v1/projects/{project['id']}/creative-assets/{rid}/review",
            json={"expected_version": 2, "status": "approved", "review_note": "Master approved"})
        assert approved.status_code == 200
        second = http.post(f"/api/v1/projects/{project['id']}/creative-assets", json={
            "asset_id": asset_id, "owner_type": "character", "owner_id": character["id"],
            "category": "master_sheet", "supersedes_id": rid})
        assert second.status_code == 201 and second.json()["revision"] == 2
        rid2 = second.json()["id"]
        assert http.post(f"/api/v1/projects/{project['id']}/creative-assets/{rid2}/review",
            json={"expected_version": 1, "status": "in_review"}).status_code == 200
        assert http.post(f"/api/v1/projects/{project['id']}/creative-assets/{rid2}/review",
            json={"expected_version": 2, "status": "approved"}).status_code == 200
        history = http.get(f"/api/v1/projects/{project['id']}/creative-assets/{rid2}/history").json()
        assert [x["status"] for x in history["items"]] == ["superseded", "approved"]
        assert history["items"][0]["version"] == 4
    finally:
        http.close(); app.dependency_overrides.clear(); Base.metadata.drop_all(bind=engine); engine.dispose()

def test_creative_assets_reject_cross_story_owner_and_stale_edits():
    http, engine = client_fixture()
    try:
        p1, c1, a1 = seed(http, "a")
        p2, c2, _ = seed(http, "b")
        foreign = make_record(http, p1, c2, a1)
        assert foreign.status_code == 404
        own = make_record(http, p1, c1, a1).json()
        edit = http.patch(f"/api/v1/projects/{p1['id']}/creative-assets/{own['id']}",
                          json={"expected_version": 1, "description": "Reference"})
        assert edit.status_code == 200
        stale = http.patch(f"/api/v1/projects/{p1['id']}/creative-assets/{own['id']}",
                           json={"expected_version": 1, "description": "Lost edit"})
        assert stale.status_code == 409
    finally:
        http.close(); app.dependency_overrides.clear(); Base.metadata.drop_all(bind=engine); engine.dispose()


def test_file_cannot_be_detached_while_creative_reference_uses_it():
    http, engine = client_fixture()
    try:
        project, character, asset_id = seed(http, "p")
        record = make_record(http, project, character, asset_id)
        assert record.status_code == 201
        link = next(item for item in http.get(f"/api/v1/projects/{project['id']}/assets").json()
                    if item["asset_id"] == asset_id)
        response = http.delete(f"/api/v1/projects/{project['id']}/assets/{link['id']}")
        assert response.status_code == 409
        assert response.json()["detail"]["code"] == "project_asset_has_creative_references"
        remaining = http.get(f"/api/v1/projects/{project['id']}/assets").json()
        assert any(item["asset_id"] == asset_id for item in remaining)
    finally:
        http.close(); app.dependency_overrides.clear(); Base.metadata.drop_all(bind=engine); engine.dispose()


def test_dependency_graph_rejects_cycles_and_stales_downstream_on_supersession():
    http, engine = client_fixture()
    try:
        project, _, character, asset_id = seed(http, "deps")
        source = make_record(http, project, character, asset_id).json()
        dependent = http.post(f"/api/v1/projects/{project['id']}/creative-assets", json={
            "asset_id": asset_id, "owner_type": "project", "owner_id": project["id"],
            "category": "storyboard_frame", "title": "Storyboard frame",
        }).json()
        assert http.post(f"/api/v1/projects/{project['id']}/creative-assets/{dependent['id']}/review",
            json={"expected_version": 1, "status": "in_review"}).status_code == 200
        assert http.post(f"/api/v1/projects/{project['id']}/creative-assets/{dependent['id']}/review",
            json={"expected_version": 2, "status": "approved"}).status_code == 200
        linked = http.post(f"/api/v1/projects/{project['id']}/creative-assets/{source['id']}/dependencies",
            json={"dependent_record_id": dependent["id"], "relationship_type": "based_on"})
        assert linked.status_code == 201
        cycle = http.post(f"/api/v1/projects/{project['id']}/creative-assets/{dependent['id']}/dependencies",
            json={"dependent_record_id": source["id"]})
        assert cycle.status_code == 409
        assert http.post(f"/api/v1/projects/{project['id']}/creative-assets/{source['id']}/review",
            json={"expected_version": 1, "status": "in_review"}).status_code == 200
        assert http.post(f"/api/v1/projects/{project['id']}/creative-assets/{source['id']}/review",
            json={"expected_version": 2, "status": "approved"}).status_code == 200
        newer_record = http.post(f"/api/v1/projects/{project['id']}/creative-assets", json={
            "asset_id": asset_id, "owner_type": "character", "owner_id": character["id"],
            "category": "master_sheet", "supersedes_id": source["id"],
        }).json()
        assert http.post(f"/api/v1/projects/{project['id']}/creative-assets/{newer_record['id']}/review",
            json={"expected_version": 1, "status": "in_review"}).status_code == 200
        assert http.post(f"/api/v1/projects/{project['id']}/creative-assets/{newer_record['id']}/review",
            json={"expected_version": 2, "status": "approved"}).status_code == 200
        history = http.get(f"/api/v1/projects/{project['id']}/creative-assets/{dependent['id']}/history").json()
        assert history["items"][0]["status"] == "stale"
    finally:
        http.close(); app.dependency_overrides.clear(); Base.metadata.drop_all(bind=engine); engine.dispose()
