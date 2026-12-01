import hashlib
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from backend.app.database import Base, get_db
from backend.app.main import app
from backend.app import storage

@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(storage, "STORAGE_ROOT", tmp_path / "storage")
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

def create_project(client):
    response = client.post("/api/v1/projects", json={"name": "Asset Test"})
    assert response.status_code == 201
    return response.json()["id"]

def test_upload_hashes_and_lists_asset(client, tmp_path):
    project_id = create_project(client)
    content = b"\x89PNG\r\n\x1a\n" + b"image-data"
    response = client.post(f"/api/v1/projects/{project_id}/assets",
                           files={"file": ("../unsafe name.png", content, "text/plain")})
    assert response.status_code == 201
    item = response.json()
    assert item["sha256"] == hashlib.sha256(content).hexdigest()
    assert item["mime_type"] == "image/png"
    assert item["filename"] == "unsafe name.png"
    blob = tmp_path / "storage" / "blobs" / item["sha256"][:2] / item["sha256"]
    assert blob.read_bytes() == content
    listed = client.get(f"/api/v1/projects/{project_id}/assets")
    assert listed.status_code == 200 and len(listed.json()) == 1

def test_detach_keeps_blob_bytes(client, tmp_path):
    project_id = create_project(client)
    content = b"ordinary text asset"
    item = client.post(f"/api/v1/projects/{project_id}/assets",
                       files={"file": ("memo.txt", content, "text/plain")}).json()
    blob = tmp_path / "storage" / "blobs" / item["sha256"][:2] / item["sha256"]
    response = client.delete(f"/api/v1/projects/{project_id}/assets/{item['id']}")
    assert response.status_code == 204
    assert blob.exists()
    assert client.get(f"/api/v1/projects/{project_id}/assets").json() == []

def test_empty_upload_rejected(client):
    project_id = create_project(client)
    response = client.post(f"/api/v1/projects/{project_id}/assets",
                           files={"file": ("empty.bin", b"", "application/octet-stream")})
    assert response.status_code == 400

def test_project_asset_preview_and_download_use_asset_identity(client):
    project_id = create_project(client)
    content = b"\x89PNG\r\n\x1a\n" + b"preview-image"
    uploaded = client.post(
        f"/api/v1/projects/{project_id}/assets",
        files={"file": ("preview.png", content, "image/png")},
    )
    assert uploaded.status_code == 201
    listed = client.get(f"/api/v1/projects/{project_id}/assets").json()[0]

    assert listed["id"] == uploaded.json()["id"]
    assert listed["asset_id"] == uploaded.json()["asset_id"]
    preview = client.get(
        f"/api/v1/projects/{project_id}/assets/{listed['asset_id']}/file?preview=true"
    )
    assert preview.status_code == 200
    assert preview.content == content
    assert preview.headers["content-type"].startswith("image/png")
    assert preview.headers["content-disposition"].startswith("inline")

    download = client.get(
        f"/api/v1/projects/{project_id}/assets/{listed['asset_id']}/file"
    )
    assert download.status_code == 200
    assert download.content == content
    assert download.headers["content-disposition"].startswith("attachment")


def test_reupload_repairs_missing_content_addressed_blob(client, tmp_path):
    project_id = create_project(client)
    content = b"recoverable asset bytes"
    first = client.post(
        f"/api/v1/projects/{project_id}/assets",
        files={"file": ("recoverable.txt", content, "text/plain")},
    )
    assert first.status_code == 201
    item = first.json()
    blob = tmp_path / "storage" / "blobs" / item["sha256"][:2] / item["sha256"]
    assert blob.read_bytes() == content

    # Simulate an interrupted/manual storage loss while retaining DB metadata.
    blob.unlink()
    assert not blob.exists()

    second = client.post(
        f"/api/v1/projects/{project_id}/assets",
        files={"file": ("recoverable-again.txt", content, "text/plain")},
    )
    assert second.status_code == 201
    assert second.json()["asset_id"] == item["asset_id"]
    assert blob.read_bytes() == content

    download = client.get(
        f"/api/v1/projects/{project_id}/assets/{item['asset_id']}/file"
    )
    assert download.status_code == 200
    assert download.content == content
