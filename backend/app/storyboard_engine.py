"""Scene-linked storyboard, immutable media references and human-reviewed takes."""
import json
from datetime import datetime, timezone
from uuid import uuid4
from fastapi import HTTPException
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session
from .models import CreativeAssetRecord, CreativeAssetReviewEvent, Story, StoryScene, ProjectAsset, Asset, StoryboardShot, StoryboardTake
from .creative_assets import mark_downstream_creative_assets_stale
from .storyboard_schemas import StoryboardShotCreate, StoryboardShotUpdate, StoryboardTakeCreate

def _now(): return datetime.now(timezone.utc)
def _json(value): return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
def _decode(raw, fallback):
    try: return json.loads(raw or "")
    except (TypeError, ValueError): return fallback

def _story(db, story_id):
    story=db.get(Story,story_id)
    if story is None: raise HTTPException(404,detail={"code":"story_not_found"})
    return story

def _scene(db, story_id, scene_id):
    scene=db.scalar(select(StoryScene).where(StoryScene.id==scene_id,StoryScene.story_id==story_id))
    if scene is None: raise HTTPException(404,detail={"code":"story_scene_not_found"})
    return scene

def _validate_evidence(scene, excerpt, source_start=None, source_end=None):
    excerpt=excerpt.strip()
    if source_start is not None or source_end is not None:
        if source_start is None or source_end is None:
            raise HTTPException(422,detail={"code":"source_range_requires_both_offsets"})
        body=scene.body or ""
        if source_end > len(body) or body[source_start:source_end] != excerpt:
            raise HTTPException(422,detail={"code":"source_excerpt_does_not_match_scene_range"})
        return
    candidates=[scene.body or "",scene.summary or ""]
    try: candidates.extend(json.loads(scene.beats_json or "[]"))
    except (TypeError,ValueError): pass
    if not any(excerpt in candidate for candidate in candidates if isinstance(candidate,str)):
        raise HTTPException(422,detail={"code":"source_excerpt_not_found_in_scene","message":"The evidence excerpt must exactly match the scene body, summary or a beat."})

def _shot_data(db, shot):
    takes=db.scalars(select(StoryboardTake).where(StoryboardTake.shot_id==shot.id).order_by(StoryboardTake.take_number)).all()
    take_items=[]
    for take in takes:
        asset=db.get(Asset,take.asset_id)
        take_items.append({"id":take.id,"take_number":take.take_number,"asset_id":take.asset_id,
          "asset_sha256":take.asset_sha256,"asset_mime_type":asset.mime_type if asset else None,
          "status":take.status,"engine_key":take.engine_key,"engine_job_id":take.engine_job_id,
          "prompt_snapshot":take.prompt_snapshot,"generation_metadata":_decode(take.generation_metadata_json,{}),
          "review_note":take.review_note,"created_at":take.created_at})
    return {"id":shot.id,"story_id":shot.story_id,"scene_id":shot.scene_id,"position":shot.position,
      "title":shot.title,"description":shot.description,"shot_size":shot.shot_size,"camera_angle":shot.camera_angle,
      "camera_movement":shot.camera_movement,"lens":shot.lens,"composition":shot.composition,"action":shot.action,
      "dialogue":shot.dialogue,"duration_seconds":float(shot.duration_seconds),"transition":shot.transition,"prompt":shot.prompt,
      "source_excerpt":shot.source_excerpt,"source_start":shot.source_start,"source_end":shot.source_end,
      "continuity_notes":shot.continuity_notes,"entity_refs":_decode(shot.entity_refs_json,[]),
      "approved_take_id":shot.approved_take_id,"version":shot.version,"takes":take_items,
      "created_at":shot.created_at,"updated_at":shot.updated_at}

def list_shots(db:Session,story_id:str,scene_id:str):
    _story(db,story_id);_scene(db,story_id,scene_id)
    rows=db.scalars(select(StoryboardShot).where(StoryboardShot.story_id==story_id,StoryboardShot.scene_id==scene_id).order_by(StoryboardShot.position)).all()
    return {"items":[_shot_data(db,row) for row in rows]}

def create_shot(db:Session,story_id:str,payload:StoryboardShotCreate):
    _story(db,story_id);scene=_scene(db,story_id,payload.scene_id);_validate_evidence(scene,payload.source_excerpt,payload.source_start,payload.source_end)
    position=(db.scalar(select(func.max(StoryboardShot.position)).where(StoryboardShot.story_id==story_id,StoryboardShot.scene_id==payload.scene_id)) or 0)+1
    data=payload.model_dump();refs=data.pop("entity_refs")
    shot=StoryboardShot(id=str(uuid4()),story_id=story_id,position=position,entity_refs_json=_json(refs),**data)
    db.add(shot);db.commit();db.refresh(shot);return _shot_data(db,shot)

def update_shot(db:Session,story_id:str,shot_id:str,payload:StoryboardShotUpdate):
    _story(db,story_id)
    shot=db.scalar(select(StoryboardShot).where(StoryboardShot.id==shot_id,StoryboardShot.story_id==story_id))
    if shot is None:
        raise HTTPException(404,detail={"code":"storyboard_shot_not_found"})
    values=payload.model_dump(exclude_unset=True,exclude={"expected_version"})
    if "title" in values:
        values["title"]=values["title"].strip()
        if not values["title"]:
            raise HTTPException(422,detail={"code":"storyboard_title_required"})
    if any(key in values for key in ("source_excerpt","source_start","source_end")):
        scene=_scene(db,story_id,shot.scene_id)
        _validate_evidence(scene,values.get("source_excerpt",shot.source_excerpt),
            values.get("source_start",shot.source_start),values.get("source_end",shot.source_end))
    if "entity_refs" in values:
        values["entity_refs_json"]=_json(values.pop("entity_refs"))
    values["version"]=StoryboardShot.version+1
    values["updated_at"]=_now()
    # Editing a shot invalidates approval and uses an atomic compare-and-swap
    # so two editors cannot both overwrite the same expected version.
    values["approved_take_id"]=None
    result=db.execute(
        update(StoryboardShot)
        .where(
            StoryboardShot.id==shot_id,
            StoryboardShot.story_id==story_id,
            StoryboardShot.version==payload.expected_version,
        )
        .values(**values)
        .execution_options(synchronize_session=False)
    )
    if result.rowcount != 1:
        db.rollback()
        current=db.get(StoryboardShot,shot_id)
        raise HTTPException(409,detail={
            "code":"storyboard_shot_version_conflict",
            "current_version":current.version if current and current.story_id==story_id else None,
        })
    db.commit()
    db.refresh(shot)
    return _shot_data(db,shot)

def reorder_shots(db:Session,story_id:str,scene_id:str,expected_story_version:int,shot_ids:list[str]):
    story=_story(db,story_id);_scene(db,story_id,scene_id)
    if story.version!=expected_story_version: raise HTTPException(409,detail={"code":"story_version_conflict","current_version":story.version})
    rows=db.scalars(select(StoryboardShot).where(StoryboardShot.story_id==story_id,StoryboardShot.scene_id==scene_id).order_by(StoryboardShot.position)).all()
    current={row.id for row in rows}
    if len(shot_ids)!=len(set(shot_ids)) or set(shot_ids)!=current: raise HTTPException(422,detail={"code":"invalid_storyboard_order"})
    for row in rows: row.position+=len(rows)+1
    db.flush();by_id={row.id:row for row in rows}
    for index,shot_id in enumerate(shot_ids,1): by_id[shot_id].position=index
    db.commit();return {"items":[_shot_data(db,by_id[sid]) for sid in shot_ids]}


def _create_take_library_record(db, story, shot, take):
    revision = (db.scalar(select(func.max(CreativeAssetRecord.revision)).where(
        CreativeAssetRecord.project_id == story.project_id,
        CreativeAssetRecord.owner_type == "shot", CreativeAssetRecord.owner_id == shot.id,
        CreativeAssetRecord.category == "storyboard_take",
    )) or 0) + 1
    record = CreativeAssetRecord(
        project_id=story.project_id, asset_id=take.asset_id, story_id=story.id,
        owner_type="shot", owner_id=shot.id, category="storyboard_take",
        title=f"{shot.title} — Take {take.take_number}",
        description="Storyboard take; review and approve before downstream use.",
        revision=revision, status="draft", prompt_snapshot=take.prompt_snapshot,
        provenance_json=_json({
            "source": "storyboard.take", "take_id": take.id,
            "take_number": take.take_number, "engine": take.engine_key,
            "engine_job_id": take.engine_job_id, "asset_sha256": take.asset_sha256,
            "generation_metadata": _decode(take.generation_metadata_json, {}),
        }),
    )
    db.add(record)
    return record


def _sync_take_library_review(db, story, shot, take, target_status, review_note=None):
    categories = {"storyboard_take", "storyboard_video_take"}
    rows = db.scalars(select(CreativeAssetRecord).where(
        CreativeAssetRecord.project_id == story.project_id,
        CreativeAssetRecord.owner_type == "shot", CreativeAssetRecord.owner_id == shot.id,
        CreativeAssetRecord.category.in_(categories),
    )).all()
    record = next((item for item in rows
                   if _decode(item.provenance_json, {}).get("take_id") == take.id), None)
    if record is None:
        return
    if target_status == "approved":
        for previous in rows:
            if previous.id != record.id and previous.category == record.category and previous.status == "approved":
                before = previous.status
                previous.status = "superseded"
                previous.version += 1
                previous.updated_at = _now()
                db.add(CreativeAssetReviewEvent(record_id=previous.id, from_status=before,
                    to_status="superseded", review_note="Superseded by a newly approved storyboard take"))
                mark_downstream_creative_assets_stale(
                    db, previous.id, "An approved storyboard take was superseded"
                )
    if record.status == target_status:
        return
    allowed = {
        "draft": {"in_review", "rejected", "archived"},
        "in_review": {"approved", "rejected", "archived"},
        "rejected": {"in_review", "archived"},
        "approved": {"superseded", "archived"},
    }
    if target_status not in allowed.get(record.status, set()):
        return
    if target_status == "superseded":
        mark_downstream_creative_assets_stale(
            db, record.id, "An approved storyboard take was superseded"
        )
    before = record.status
    record.status = target_status
    record.review_note = review_note
    record.version += 1
    record.updated_at = _now()
    db.add(CreativeAssetReviewEvent(record_id=record.id, from_status=before,
        to_status=target_status, review_note=review_note))


def create_take(db:Session,story_id:str,shot_id:str,payload:StoryboardTakeCreate):
    _story(db,story_id)
    shot=db.scalar(select(StoryboardShot).where(StoryboardShot.id==shot_id,StoryboardShot.story_id==story_id))
    if shot is None: raise HTTPException(404,detail={"code":"storyboard_shot_not_found"})
    asset=db.get(Asset,payload.asset_id)
    if asset is None: raise HTTPException(404,detail={"code":"asset_not_found"})
    linked=db.scalar(select(ProjectAsset.id).join(Story,Story.project_id==ProjectAsset.project_id).where(Story.id==story_id,ProjectAsset.asset_id==asset.id))
    if linked is None: raise HTTPException(422,detail={"code":"asset_not_attached_to_story_project"})
    number=(db.scalar(select(func.max(StoryboardTake.take_number)).where(StoryboardTake.shot_id==shot_id)) or 0)+1
    take=StoryboardTake(id=str(uuid4()),shot_id=shot_id,take_number=number,asset_id=asset.id,asset_sha256=asset.sha256,
      prompt_snapshot=payload.prompt_snapshot,engine_key=payload.engine_key,engine_job_id=payload.engine_job_id,
      generation_metadata_json=_json(payload.generation_metadata),status="generated")
    db.add(take)
    db.flush()
    _create_take_library_record(db, _story(db, story_id), shot, take)
    db.commit()
    db.refresh(take)
    return _shot_data(db,shot)

def review_take(
    db:Session,story_id:str,shot_id:str,take_id:str,status:str,
    review_note:str|None,expected_version:int,
):
    _story(db,story_id)
    shot=db.scalar(select(StoryboardShot).where(
        StoryboardShot.id==shot_id,StoryboardShot.story_id==story_id
    ))
    if shot is None:
        raise HTTPException(404,detail={"code":"storyboard_shot_not_found"})
    take=db.scalar(select(StoryboardTake).where(
        StoryboardTake.id==take_id,StoryboardTake.shot_id==shot_id
    ))
    if take is None:
        raise HTTPException(404,detail={"code":"storyboard_take_not_found"})
    if status=="approved" and take.status not in ("selected","approved"):
        raise HTTPException(409,detail={"code":"take_must_be_selected_before_approval"})
    if status=="selected" and take.status=="rejected":
        raise HTTPException(409,detail={"code":"rejected_take_cannot_be_selected"})

    approved_take_id=shot.approved_take_id
    if status in ("selected","approved"):
        approved_take_id=take.id if status=="approved" else None
    elif status=="rejected" and approved_take_id==take.id:
        approved_take_id=None

    # The shot version serializes all review transitions for its takes. Only
    # one reviewer can change selection/approval from a given version.
    result=db.execute(
        update(StoryboardShot)
        .where(
            StoryboardShot.id==shot_id,
            StoryboardShot.story_id==story_id,
            StoryboardShot.version==expected_version,
        )
        .values(
            approved_take_id=approved_take_id,
            version=StoryboardShot.version+1,
            updated_at=_now(),
        )
        .execution_options(synchronize_session=False)
    )
    if result.rowcount != 1:
        db.rollback()
        current=db.get(StoryboardShot,shot_id)
        raise HTTPException(409,detail={
            "code":"storyboard_shot_version_conflict",
            "current_version":current.version if current and current.story_id==story_id else None,
        })

    previous_approved = db.scalars(select(StoryboardTake).where(
        StoryboardTake.shot_id == shot_id, StoryboardTake.id != take_id,
        StoryboardTake.status == "approved",
    )).all()
    if status=="approved":
        db.execute(
            update(StoryboardTake)
            .where(
                StoryboardTake.shot_id==shot_id,
                StoryboardTake.id!=take_id,
                StoryboardTake.status=="approved",
            )
            .values(status="generated")
        )
    elif status=="selected":
        db.execute(
            update(StoryboardTake)
            .where(
                StoryboardTake.shot_id==shot_id,
                StoryboardTake.id!=take_id,
                StoryboardTake.status.in_(["selected","approved"]),
            )
            .values(status="generated")
        )
    db.execute(
        update(StoryboardTake)
        .where(StoryboardTake.id==take_id,StoryboardTake.shot_id==shot_id)
        .values(status=status,review_note=review_note)
    )
    story = _story(db, story_id)
    for previous in previous_approved:
        _sync_take_library_review(db, story, shot, previous, "superseded",
                                  "Superseded after another storyboard take was selected or approved")
    library_status = {"selected": "in_review", "approved": "approved", "rejected": "rejected"}.get(status)
    if library_status:
        _sync_take_library_review(db, story, shot, take, library_status, review_note)
    db.commit()
    db.refresh(shot)
    return _shot_data(db,shot)
