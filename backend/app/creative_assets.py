"""Project-scoped semantic creative asset library; binaries remain in Asset storage."""
import json
import re
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from .character_world import Character, Location
from .database import get_db
from .models import Asset, CreativeAssetDependency, CreativeAssetRecord, CreativeAssetReviewEvent, Project, ProjectAsset, Story, StoryScene, StoryboardShot
from .props import StoryProp

router = APIRouter(prefix="/api/v1/projects/{project_id}/creative-assets", tags=["creative-assets"])
OWNERS = {"project", "story", "character", "location", "prop", "scene", "shot"}
TRANSITIONS = {"draft": {"in_review", "rejected", "archived"},
               "in_review": {"approved", "rejected", "archived"},
               "rejected": {"in_review", "archived"},
               "approved": {"archived"}, "superseded": {"archived"}, "stale": {"in_review", "archived"}, "archived": set()}


def _now():
    return datetime.now(timezone.utc)


def _json(value):
    return json.dumps(value or {}, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


class CreativeAssetCreate(BaseModel):
    asset_id: str = Field(min_length=36, max_length=36)
    owner_type: str = Field(min_length=1, max_length=24)
    owner_id: str = Field(min_length=36, max_length=36)
    category: str = Field(min_length=1, max_length=80)
    title: str | None = Field(default=None, max_length=240)
    description: str | None = Field(default=None, max_length=8000)
    prompt_snapshot: str | None = Field(default=None, max_length=20000)
    provenance: dict = Field(default_factory=dict)
    supersedes_id: str | None = Field(default=None, min_length=36, max_length=36)

    @field_validator("owner_type", "category")
    @classmethod
    def normalize_key(cls, value):
        value = value.strip().casefold()
        if not re.fullmatch(r"[a-z][a-z0-9_-]{0,79}", value):
            raise ValueError("Invalid owner type or category")
        return value

    @field_validator("title")
    @classmethod
    def normalize_title(cls, value):
        if value is None:
            return value
        value = value.strip()
        if not value:
            raise ValueError("Title cannot be blank")
        return value

    @model_validator(mode="after")
    def bound_provenance(self):
        if len(_json(self.provenance)) > 16000:
            raise ValueError("Provenance is too large")
        return self


class CreativeAssetEdit(BaseModel):
    expected_version: int = Field(ge=1)
    title: str | None = Field(default=None, min_length=1, max_length=240)
    description: str | None = Field(default=None, max_length=8000)
    prompt_snapshot: str | None = Field(default=None, max_length=20000)
    provenance: dict | None = None

    @field_validator("title")
    @classmethod
    def normalize_title(cls, value):
        if value is None:
            return value
        value = value.strip()
        if not value:
            raise ValueError("Title cannot be blank")
        return value

    @model_validator(mode="after")
    def bound_provenance(self):
        if self.provenance is not None and len(_json(self.provenance)) > 16000:
            raise ValueError("Provenance is too large")
        return self


class CreativeAssetReview(BaseModel):
    expected_version: int = Field(ge=1)
    status: str = Field(pattern="^(in_review|approved|rejected|archived)$")
    review_note: str | None = Field(default=None, max_length=2000)


def _project(db: Session, project_id: str):
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(404, detail={"code": "project_not_found"})
    if project.status != "active":
        raise HTTPException(409, detail={"code": "project_archived"})
    return project


def _story_for_owner(db: Session, project_id: str, owner_type: str, owner_id: str):
    if owner_type == "project":
        if owner_id != project_id:
            raise HTTPException(404, detail={"code": "creative_asset_owner_not_found"})
        return None
    if owner_type == "story":
        entity = db.get(Story, owner_id)
        story_id = owner_id if entity and entity.project_id == project_id else None
    elif owner_type == "character":
        entity = db.get(Character, owner_id)
        story_id = entity.story_id if entity else None
    elif owner_type == "location":
        entity = db.get(Location, owner_id)
        story_id = entity.story_id if entity else None
    elif owner_type == "prop":
        entity = db.get(StoryProp, owner_id)
        story_id = entity.story_id if entity else None
    elif owner_type == "scene":
        entity = db.get(StoryScene, owner_id)
        story_id = entity.story_id if entity else None
    elif owner_type == "shot":
        entity = db.get(StoryboardShot, owner_id)
        story_id = entity.story_id if entity else None
    else:
        raise HTTPException(422, detail={"code": "creative_asset_owner_type_invalid"})
    story = db.get(Story, story_id) if story_id else None
    if story is None or story.project_id != project_id:
        raise HTTPException(404, detail={"code": "creative_asset_owner_not_found"})
    return story.id


def _out(db: Session, row: CreativeAssetRecord):
    asset = db.get(Asset, row.asset_id)
    return {"id": row.id, "project_id": row.project_id, "asset_id": row.asset_id,
            "asset_sha256": asset.sha256 if asset else None, "asset_mime_type": asset.mime_type if asset else None, "owner_type": row.owner_type,
            "owner_id": row.owner_id, "story_id": row.story_id, "category": row.category,
            "title": row.title, "description": row.description, "revision": row.revision,
            "status": row.status, "prompt_snapshot": row.prompt_snapshot,
            "provenance": json.loads(row.provenance_json or "{}"), "review_note": row.review_note,
            "supersedes_id": row.supersedes_id, "version": row.version,
            "created_at": row.created_at, "updated_at": row.updated_at}


def _events(db: Session, record_id: str):
    rows = db.scalars(select(CreativeAssetReviewEvent).where(
        CreativeAssetReviewEvent.record_id == record_id
    ).order_by(CreativeAssetReviewEvent.created_at, CreativeAssetReviewEvent.id)).all()
    return [{"id": x.id, "from_status": x.from_status, "to_status": x.to_status,
             "review_note": x.review_note, "created_at": x.created_at} for x in rows]



class CreativeAssetDependencyCreate(BaseModel):
    dependent_record_id: str = Field(min_length=36, max_length=36)
    relationship_type: str = Field(default="derived_from", min_length=1, max_length=40)

    @field_validator("relationship_type")
    @classmethod
    def normalize_relationship(cls, value):
        value = value.strip().casefold()
        if not re.fullmatch(r"[a-z][a-z0-9_-]{0,39}", value):
            raise ValueError("Invalid dependency relationship")
        return value


def mark_downstream_creative_assets_stale(db: Session, source_record_id: str,
                                           reason: str = "An upstream approved reference changed"):
    queue = [source_record_id]
    visited = {source_record_id}
    while queue:
        current = queue.pop(0)
        dependent_ids = db.scalars(select(CreativeAssetDependency.dependent_record_id).where(
            CreativeAssetDependency.source_record_id == current
        )).all()
        for dependent_id in dependent_ids:
            if dependent_id in visited:
                continue
            visited.add(dependent_id)
            row = db.get(CreativeAssetRecord, dependent_id)
            if row is None:
                continue
            if row.status in {"draft", "in_review", "approved"}:
                previous = row.status
                changed = db.execute(update(CreativeAssetRecord).where(
                    CreativeAssetRecord.id == row.id,
                    CreativeAssetRecord.version == row.version,
                    CreativeAssetRecord.status == previous,
                ).values(status="stale", review_note=reason,
                         version=CreativeAssetRecord.version + 1, updated_at=_now()
                ).execution_options(synchronize_session=False))
                if changed.rowcount:
                    db.add(CreativeAssetReviewEvent(record_id=row.id, from_status=previous,
                        to_status="stale", review_note=reason))
            queue.append(dependent_id)


@router.post("", status_code=201)
def create_record(project_id: str, payload: CreativeAssetCreate, db: Session = Depends(get_db)):
    _project(db, project_id)
    if payload.owner_type not in OWNERS:
        raise HTTPException(422, detail={"code": "creative_asset_owner_type_invalid"})
    linked = db.scalar(select(ProjectAsset.id).where(
        ProjectAsset.project_id == project_id, ProjectAsset.asset_id == payload.asset_id))
    if linked is None:
        raise HTTPException(404, detail={"code": "creative_asset_file_not_linked_to_project"})
    asset = db.get(Asset, payload.asset_id)
    if asset is None:
        raise HTTPException(404, detail={"code": "asset_not_found"})
    story_id = _story_for_owner(db, project_id, payload.owner_type, payload.owner_id)
    if payload.supersedes_id:
        old = db.get(CreativeAssetRecord, payload.supersedes_id)
        if not old or (old.project_id, old.owner_type, old.owner_id, old.category) != (
            project_id, payload.owner_type, payload.owner_id, payload.category
        ):
            raise HTTPException(404, detail={"code": "creative_asset_superseded_record_not_found"})
    max_revision = db.scalar(
        select(func.max(CreativeAssetRecord.revision)).where(
            CreativeAssetRecord.project_id == project_id,
            CreativeAssetRecord.owner_type == payload.owner_type,
            CreativeAssetRecord.owner_id == payload.owner_id,
            CreativeAssetRecord.category == payload.category,
        )
    )
    revision = (max_revision or 0) + 1
    row = CreativeAssetRecord(project_id=project_id, asset_id=asset.id, story_id=story_id,
        owner_type=payload.owner_type, owner_id=payload.owner_id, category=payload.category,
        title=payload.title or payload.category.replace("_", " ").title(), description=payload.description,
        revision=revision, status="draft", prompt_snapshot=payload.prompt_snapshot,
        provenance_json=_json(payload.provenance), supersedes_id=payload.supersedes_id)
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, detail={"code": "creative_asset_revision_conflict"})
    db.refresh(row)
    return _out(db, row)


@router.get("")
def list_records(project_id: str, owner_type: str | None = Query(None, max_length=24),
    owner_id: str | None = Query(None, min_length=36, max_length=36),
    category: str | None = Query(None, max_length=80), status: str | None = Query(None, max_length=16),
    limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
    db: Session = Depends(get_db)):
    if db.get(Project, project_id) is None:
        raise HTTPException(404, detail={"code": "project_not_found"})
    q = select(CreativeAssetRecord).where(CreativeAssetRecord.project_id == project_id)
    count = select(func.count()).select_from(CreativeAssetRecord).where(CreativeAssetRecord.project_id == project_id)
    for col, value in ((CreativeAssetRecord.owner_type, owner_type), (CreativeAssetRecord.owner_id, owner_id),
                       (CreativeAssetRecord.category, category), (CreativeAssetRecord.status, status)):
        if value is not None:
            q, count = q.where(col == value), count.where(col == value)
    rows = db.scalars(q.order_by(CreativeAssetRecord.created_at.desc(), CreativeAssetRecord.id)
                      .limit(limit).offset(offset)).all()
    return {"items": [_out(db, x) for x in rows], "total": db.scalar(count) or 0,
            "limit": limit, "offset": offset}


@router.patch("/{record_id}")
def edit_record(project_id: str, record_id: str, payload: CreativeAssetEdit, db: Session = Depends(get_db)):
    _project(db, project_id)
    row = db.scalar(select(CreativeAssetRecord).where(
        CreativeAssetRecord.id == record_id, CreativeAssetRecord.project_id == project_id))
    if row is None:
        raise HTTPException(404, detail={"code": "creative_asset_not_found"})
    if row.status in {"approved", "superseded", "archived"}:
        raise HTTPException(409, detail={"code": "creative_asset_immutable_state"})
    values = payload.model_dump(exclude_unset=True, exclude={"expected_version"})
    if "provenance" in values:
        values["provenance_json"] = _json(values.pop("provenance"))
    values.update(version=CreativeAssetRecord.version + 1, updated_at=_now())
    result = db.execute(update(CreativeAssetRecord).where(
        CreativeAssetRecord.id == record_id, CreativeAssetRecord.project_id == project_id,
        CreativeAssetRecord.version == payload.expected_version
    ).values(**values).execution_options(synchronize_session=False))
    if result.rowcount != 1:
        db.rollback()
        current = db.get(CreativeAssetRecord, record_id)
        raise HTTPException(409, detail={"code": "creative_asset_version_conflict",
                                         "current_version": current.version if current else None})
    db.commit()
    db.refresh(row)
    return _out(db, row)


@router.post("/{record_id}/review")
def review_record(project_id: str, record_id: str, payload: CreativeAssetReview, db: Session = Depends(get_db)):
    _project(db, project_id)
    row = db.scalar(select(CreativeAssetRecord).where(
        CreativeAssetRecord.id == record_id, CreativeAssetRecord.project_id == project_id))
    if row is None:
        raise HTTPException(404, detail={"code": "creative_asset_not_found"})
    if payload.status not in TRANSITIONS.get(row.status, set()):
        raise HTTPException(409, detail={"code": "creative_asset_transition_not_allowed"})
    previous = row.status
    if payload.status == "approved":
        old_rows = db.scalars(select(CreativeAssetRecord).where(
            CreativeAssetRecord.project_id == project_id, CreativeAssetRecord.owner_type == row.owner_type,
            CreativeAssetRecord.owner_id == row.owner_id, CreativeAssetRecord.category == row.category,
            CreativeAssetRecord.status == "approved", CreativeAssetRecord.id != row.id)).all()
        for old in old_rows:
            changed = db.execute(update(CreativeAssetRecord).where(
                CreativeAssetRecord.id == old.id, CreativeAssetRecord.version == old.version,
                CreativeAssetRecord.status == "approved").values(
                    status="superseded", version=CreativeAssetRecord.version + 1, updated_at=_now()
                ).execution_options(synchronize_session=False))
            if changed.rowcount:
                db.add(CreativeAssetReviewEvent(record_id=old.id, from_status="approved",
                    to_status="superseded", review_note="Superseded by a newer approved revision"))
                mark_downstream_creative_assets_stale(
                    db, old.id, "An upstream approved reference was superseded by a newer revision"
                )
    changed = db.execute(update(CreativeAssetRecord).where(
        CreativeAssetRecord.id == record_id, CreativeAssetRecord.project_id == project_id,
        CreativeAssetRecord.version == payload.expected_version, CreativeAssetRecord.status == previous
    ).values(status=payload.status, review_note=payload.review_note,
             version=CreativeAssetRecord.version + 1, updated_at=_now()
    ).execution_options(synchronize_session=False))
    if changed.rowcount != 1:
        db.rollback()
        current = db.get(CreativeAssetRecord, record_id)
        raise HTTPException(409, detail={"code": "creative_asset_version_conflict",
                                         "current_version": current.version if current else None})
    db.add(CreativeAssetReviewEvent(record_id=record_id, from_status=previous,
        to_status=payload.status, review_note=payload.review_note))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, detail={"code": "creative_asset_approval_conflict"})
    db.refresh(row)
    return {"record": _out(db, row), "history": _events(db, record_id)}



@router.post("/{record_id}/dependencies", status_code=201)
def create_dependency(project_id: str, record_id: str, payload: CreativeAssetDependencyCreate,
                      db: Session = Depends(get_db)):
    _project(db, project_id)
    source = db.scalar(select(CreativeAssetRecord).where(
        CreativeAssetRecord.id == record_id, CreativeAssetRecord.project_id == project_id))
    dependent = db.scalar(select(CreativeAssetRecord).where(
        CreativeAssetRecord.id == payload.dependent_record_id,
        CreativeAssetRecord.project_id == project_id))
    if source is None or dependent is None:
        raise HTTPException(404, detail={"code": "creative_asset_dependency_record_not_found"})
    if source.id == dependent.id:
        raise HTTPException(409, detail={"code": "creative_asset_dependency_cycle"})
    edges = db.execute(select(CreativeAssetDependency.source_record_id,
                              CreativeAssetDependency.dependent_record_id).where(
        CreativeAssetDependency.project_id == project_id
    )).all()
    adjacency: dict[str, list[str]] = {}
    for upstream, downstream in edges:
        adjacency.setdefault(upstream, []).append(downstream)
    pending, visited = [dependent.id], set()
    while pending:
        current = pending.pop()
        if current == source.id:
            raise HTTPException(409, detail={"code": "creative_asset_dependency_cycle"})
        if current in visited:
            continue
        visited.add(current)
        pending.extend(adjacency.get(current, []))
    link = CreativeAssetDependency(project_id=project_id, source_record_id=source.id,
                                   dependent_record_id=dependent.id,
                                   relationship_type=payload.relationship_type)
    db.add(link)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, detail={"code": "creative_asset_dependency_exists"})
    db.refresh(link)
    return {"id": link.id, "project_id": project_id, "source_record_id": source.id,
            "dependent_record_id": dependent.id, "relationship_type": link.relationship_type,
            "created_at": link.created_at}


@router.get("/{record_id}/dependencies")
def list_dependencies(project_id: str, record_id: str, db: Session = Depends(get_db)):
    row = db.scalar(select(CreativeAssetRecord).where(
        CreativeAssetRecord.id == record_id, CreativeAssetRecord.project_id == project_id))
    if row is None:
        raise HTTPException(404, detail={"code": "creative_asset_not_found"})
    links = db.scalars(select(CreativeAssetDependency).where(
        CreativeAssetDependency.project_id == project_id,
        (CreativeAssetDependency.source_record_id == record_id)
        | (CreativeAssetDependency.dependent_record_id == record_id),
    ).order_by(CreativeAssetDependency.created_at, CreativeAssetDependency.id)).all()
    return {"items": [{
        "id": link.id, "source_record_id": link.source_record_id,
        "dependent_record_id": link.dependent_record_id,
        "relationship_type": link.relationship_type, "created_at": link.created_at,
        "direction": "outgoing" if link.source_record_id == record_id else "incoming",
    } for link in links]}


@router.get("/{record_id}/history")
def get_record_history(project_id: str, record_id: str, db: Session = Depends(get_db)):
    row = db.scalar(select(CreativeAssetRecord).where(
        CreativeAssetRecord.id == record_id, CreativeAssetRecord.project_id == project_id))
    if row is None:
        raise HTTPException(404, detail={"code": "creative_asset_not_found"})
    family = db.scalars(select(CreativeAssetRecord).where(
        CreativeAssetRecord.project_id == project_id, CreativeAssetRecord.owner_type == row.owner_type,
        CreativeAssetRecord.owner_id == row.owner_id, CreativeAssetRecord.category == row.category
    ).order_by(CreativeAssetRecord.revision)).all()
    return {"items": [_out(db, x) for x in family],
            "review_events": {x.id: _events(db, x.id) for x in family}}
