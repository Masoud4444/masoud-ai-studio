import json
import re
from datetime import datetime, timezone
from uuid import uuid4
from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from .models import Project
from .schemas import ProjectContext, ProjectCreate, ProjectUpdate

def make_slug(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.strip().lower()).strip("-")
    return slug[:160] or f"project-{uuid4().hex[:10]}"

def serialize(project: Project) -> dict:
    return {
        "id": project.id, "slug": project.slug, "name": project.name,
        "description": project.description, "project_type": project.project_type,
        "status": project.status, "settings": json.loads(project.settings_json),
        "metadata": json.loads(project.metadata_json),
        "context": ProjectContext.model_validate(json.loads(project.context_json or "{}")).model_dump(),
        "created_at": project.created_at,
        "updated_at": project.updated_at, "archived_at": project.archived_at,
        "version": project.version,
    }

def create_project(db: Session, payload: ProjectCreate) -> Project:
    project = Project(
        slug=make_slug(payload.slug or payload.name), name=payload.name.strip(),
        description=payload.description, project_type=payload.project_type,
        settings_json=json.dumps(payload.settings), metadata_json=json.dumps(payload.metadata),
        context_json=payload.context.model_dump_json(),
    )
    db.add(project)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail={"code": "slug_conflict", "message": "Project slug already exists"})
    db.refresh(project)
    return project

def list_projects(db: Session, limit: int = 50, offset: int = 0, include_archived: bool = False, search: str | None = None):
    query = select(Project)
    count_query = select(func.count()).select_from(Project)
    if not include_archived:
        query = query.where(Project.status == "active")
        count_query = count_query.where(Project.status == "active")
    needle = (search or "").strip()
    if needle:
        escaped = needle.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        pattern = f"%{escaped}%"
        matching = or_(
            Project.name.ilike(pattern, escape="\\"),
            Project.slug.ilike(pattern, escape="\\"),
            Project.description.ilike(pattern, escape="\\"),
        )
        query = query.where(matching)
        count_query = count_query.where(matching)
    total = db.scalar(count_query) or 0
    items = db.scalars(query.order_by(Project.created_at.desc(), Project.id.asc()).limit(limit).offset(offset)).all()
    return items, total

def get_project(db: Session, project_id: str) -> Project:
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=404, detail={"code": "project_not_found"})
    return project

def update_project(db: Session, project_id: str, payload: ProjectUpdate) -> Project:
    project = get_project(db, project_id)
    if project.status != "active":
        raise HTTPException(status_code=409, detail={"code": "project_archived"})
    if project.version != payload.expected_version:
        raise HTTPException(status_code=409, detail={"code": "version_conflict", "current_version": project.version})
    for key, value in payload.model_dump(exclude={"expected_version"}, exclude_unset=True).items():
        if key == "settings" and value is not None:
            project.settings_json = json.dumps(value)
        elif key == "metadata" and value is not None:
            project.metadata_json = json.dumps(value)
        elif key == "context" and value is not None:
            project.context_json = ProjectContext.model_validate(value).model_dump_json()
        elif key == "name" and value is not None:
            project.name = value.strip()
        elif key == "description":
            project.description = value
        elif key == "project_type" and value is not None:
            project.project_type = value
    project.version += 1
    project.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(project)
    return project

def set_archived(
    db: Session, project_id: str, archived: bool, expected_version: int | None = None
) -> Project:
    project = get_project(db, project_id)
    if expected_version is not None and project.version != expected_version:
        raise HTTPException(status_code=409, detail={
            "code": "version_conflict", "current_version": project.version,
        })

    target_status = "archived" if archived else "active"
    if project.status == target_status:
        return project

    project.status = target_status
    project.archived_at = datetime.now(timezone.utc) if archived else None
    project.version += 1
    project.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(project)
    return project
