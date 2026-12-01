"""Agent Manager: versioned agent configuration, bounded budgets and explicit tool grants.

This module configures agents only. It does not execute tools or call model providers.
"""
import json
import hashlib
import re
from decimal import Decimal
from datetime import date
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import case, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .models import AIProvider, AgentEvent, AgentToolGrant, AgentBudgetReservation, StudioAgent
from .agent_schemas import AgentCreate, AgentUpdate, AgentToolsUpdate


def _now():
    return datetime.now(timezone.utc)


def _event(db: Session, agent_id: str, event_type: str, detail: dict | None = None):
    db.add(AgentEvent(
        id=str(uuid4()), agent_id=agent_id, event_type=event_type,
        detail_json=json.dumps(detail or {}, ensure_ascii=False, allow_nan=False, separators=(",", ":")),
        created_at=_now(),
    ))


def _serialize(agent: StudioAgent, db: Session) -> dict:
    grants = db.scalars(
        select(AgentToolGrant).where(AgentToolGrant.agent_id == agent.id)
        .order_by(AgentToolGrant.tool_name.asc())
    ).all()
    return {
        "id": agent.id, "slug": agent.slug, "name": agent.name,
        "description": agent.description, "purpose": agent.purpose,
        "system_prompt": agent.system_prompt, "status": agent.status,
        "provider_id": agent.provider_id, "model_id": agent.model_id,
        "temperature": float(agent.temperature),
        "max_output_tokens": agent.max_output_tokens,
        "max_cost_per_run_usd": float(agent.max_cost_per_run_usd),
        "monthly_budget_usd": float(agent.monthly_budget_usd),
        "permissions": json.loads(agent.permissions_json),
        "version": agent.version,
        "tools": [{
            "tool_name": g.tool_name, "permission": g.permission,
            "approval_required": g.approval_required, "is_enabled": g.is_enabled,
        } for g in grants],
        "created_at": agent.created_at, "updated_at": agent.updated_at,
    }


def create_agent(db: Session, payload: AgentCreate) -> dict:
    if (payload.provider_id is None) != (payload.model_id is None):
        raise HTTPException(status_code=422, detail={"code": "provider_and_model_must_be_paired"})
    if payload.provider_id:
        provider = db.get(AIProvider, payload.provider_id)
        if provider is None or not provider.is_enabled:
            raise HTTPException(status_code=422, detail={"code": "agent_provider_unavailable"})
        if payload.model_id not in json.loads(provider.models_json):
            raise HTTPException(status_code=422, detail={"code": "agent_model_not_registered"})
    agent = StudioAgent(
        slug=payload.slug, name=payload.name.strip(), description=payload.description,
        purpose=payload.purpose.strip(), system_prompt=payload.system_prompt,
        provider_id=payload.provider_id, model_id=payload.model_id,
        temperature=payload.temperature, max_output_tokens=payload.max_output_tokens,
        max_cost_per_run_usd=payload.max_cost_per_run_usd,
        monthly_budget_usd=payload.monthly_budget_usd,
        permissions_json=json.dumps(payload.permissions, ensure_ascii=False, allow_nan=False),
        status="draft", version=1, created_at=_now(), updated_at=_now(),
    )
    db.add(agent)
    try:
        db.flush()
        _event(db, agent.id, "agent_created", {"version": 1})
        db.commit()
        db.refresh(agent)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail={"code": "agent_slug_conflict"})
    return _serialize(agent, db)


def get_agent(db: Session, agent_id: str) -> dict:
    agent = db.get(StudioAgent, agent_id)
    if agent is None:
        raise HTTPException(status_code=404, detail={"code": "agent_not_found"})
    return _serialize(agent, db)


def list_agents(db: Session, limit: int = 50, offset: int = 0, status: str | None = None) -> dict:
    query = select(StudioAgent)
    count = select(func.count()).select_from(StudioAgent)
    if status:
        query = query.where(StudioAgent.status == status)
        count = count.where(StudioAgent.status == status)
    total = db.scalar(count) or 0
    agents = db.scalars(query.order_by(StudioAgent.created_at.desc()).offset(offset).limit(limit)).all()
    return {"items": [_serialize(a, db) for a in agents], "total": total, "limit": limit, "offset": offset}


def update_agent(db: Session, agent_id: str, payload: AgentUpdate) -> dict:
    agent = db.get(StudioAgent, agent_id)
    if agent is None:
        raise HTTPException(status_code=404, detail={"code": "agent_not_found"})
    if agent.status == "enabled":
        raise HTTPException(status_code=409, detail={"code": "disable_agent_before_editing"})
    if agent.version != payload.expected_version:
        raise HTTPException(status_code=409, detail={
            "code": "agent_version_conflict", "current_version": agent.version,
        })
    changes = payload.model_dump(exclude_unset=True, exclude={"expected_version"})
    if not changes:
        return _serialize(agent, db)
    provider_id = changes.get("provider_id", agent.provider_id)
    model_id = changes.get("model_id", agent.model_id)
    if (provider_id is None) != (model_id is None):
        raise HTTPException(status_code=422, detail={"code": "provider_and_model_must_be_paired"})
    if provider_id:
        provider = db.get(AIProvider, provider_id)
        if provider is None or not provider.is_enabled:
            raise HTTPException(status_code=422, detail={"code": "agent_provider_unavailable"})
        if model_id not in json.loads(provider.models_json):
            raise HTTPException(status_code=422, detail={"code": "agent_model_not_registered"})
    if "permissions" in changes:
        changes["permissions_json"] = json.dumps(changes.pop("permissions"), ensure_ascii=False, allow_nan=False)
    for key, value in list(changes.items()):
        if key in {"name", "purpose"} and isinstance(value, str):
            changes[key] = value.strip()

    result = db.execute(
        update(StudioAgent)
        .where(
            StudioAgent.id == agent_id,
            StudioAgent.status != "enabled",
            StudioAgent.version == payload.expected_version,
        )
        .values(**changes, version=StudioAgent.version + 1, updated_at=_now())
        .execution_options(synchronize_session=False)
    )
    if result.rowcount != 1:
        db.rollback()
        current = db.get(StudioAgent, agent_id)
        if current and current.status == "enabled":
            raise HTTPException(status_code=409, detail={"code": "disable_agent_before_editing"})
        raise HTTPException(status_code=409, detail={
            "code": "agent_version_conflict",
            "current_version": current.version if current else None,
        })
    db.refresh(agent)
    _event(db, agent.id, "agent_updated", {
        "version": agent.version, "fields": sorted(changes.keys()),
    })
    db.commit()
    db.refresh(agent)
    return _serialize(agent, db)


def replace_agent_tools(db: Session, agent_id: str, payload: AgentToolsUpdate) -> dict:
    agent = db.get(StudioAgent, agent_id)
    if agent is None:
        raise HTTPException(status_code=404, detail={"code": "agent_not_found"})
    if agent.status == "enabled":
        raise HTTPException(status_code=409, detail={"code": "disable_agent_before_editing_tools"})
    names = [g.tool_name for g in payload.grants]
    if len(names) != len(set(names)):
        raise HTTPException(status_code=422, detail={"code": "duplicate_tool_grant"})
    observed_version, observed_status = agent.version, agent.status
    db.query(AgentToolGrant).filter(AgentToolGrant.agent_id == agent_id).delete(synchronize_session=False)
    for grant in payload.grants:
        db.add(AgentToolGrant(
            id=str(uuid4()), agent_id=agent_id, tool_name=grant.tool_name,
            permission=grant.permission, approval_required=grant.approval_required,
            is_enabled=grant.is_enabled, created_at=_now(),
        ))
    result = db.execute(
        update(StudioAgent)
        .where(
            StudioAgent.id == agent_id,
            StudioAgent.version == observed_version,
            StudioAgent.status == observed_status,
        )
        .values(version=StudioAgent.version + 1, updated_at=_now())
        .execution_options(synchronize_session=False)
    )
    if result.rowcount != 1:
        db.rollback()
        current = db.get(StudioAgent, agent_id)
        if current and current.status == "enabled":
            raise HTTPException(status_code=409, detail={"code": "disable_agent_before_editing_tools"})
        raise HTTPException(status_code=409, detail={
            "code": "agent_version_conflict",
            "current_version": current.version if current else None,
        })
    db.refresh(agent)
    _event(db, agent.id, "agent_tools_replaced", {"tool_count": len(payload.grants), "version": agent.version})
    db.commit()
    db.refresh(agent)
    return _serialize(agent, db)


def enable_agent(db: Session, agent_id: str) -> dict:
    agent = db.get(StudioAgent, agent_id)
    if agent is None:
        raise HTTPException(status_code=404, detail={"code": "agent_not_found"})
    if agent.status == "enabled":
        return _serialize(agent, db)
    if not agent.system_prompt.strip():
        raise HTTPException(status_code=409, detail={"code": "agent_system_prompt_required"})
    if not agent.provider_id or not agent.model_id:
        raise HTTPException(status_code=409, detail={"code": "agent_provider_model_required"})
    provider = db.get(AIProvider, agent.provider_id)
    if provider is None or not provider.is_enabled or agent.model_id not in json.loads(provider.models_json):
        raise HTTPException(status_code=409, detail={"code": "agent_provider_model_unavailable"})
    grants = db.scalars(select(AgentToolGrant).where(
        AgentToolGrant.agent_id == agent_id, AgentToolGrant.is_enabled.is_(True)
    )).all()
    if any(g.permission in {"write", "execute"} and not g.approval_required for g in grants):
        raise HTTPException(status_code=409, detail={"code": "unsafe_tool_grant"})
    observed_version, observed_status = agent.version, agent.status
    result = db.execute(
        update(StudioAgent)
        .where(
            StudioAgent.id == agent_id,
            StudioAgent.version == observed_version,
            StudioAgent.status == observed_status,
        )
        .values(status="enabled", version=StudioAgent.version + 1, updated_at=_now())
        .execution_options(synchronize_session=False)
    )
    if result.rowcount != 1:
        db.rollback()
        current = db.get(StudioAgent, agent_id)
        if current and current.status == "enabled":
            return _serialize(current, db)
        raise HTTPException(status_code=409, detail={
            "code": "agent_version_conflict",
            "current_version": current.version if current else None,
        })
    db.refresh(agent)
    _event(db, agent.id, "agent_enabled", {"version": agent.version})
    db.commit()
    db.refresh(agent)
    return _serialize(agent, db)


def disable_agent(db: Session, agent_id: str) -> dict:
    agent = db.get(StudioAgent, agent_id)
    if agent is None:
        raise HTTPException(status_code=404, detail={"code": "agent_not_found"})
    if agent.status != "disabled":
        before, observed_version = agent.status, agent.version
        result = db.execute(
            update(StudioAgent)
            .where(
                StudioAgent.id == agent_id,
                StudioAgent.version == observed_version,
                StudioAgent.status == before,
            )
            .values(status="disabled", version=StudioAgent.version + 1, updated_at=_now())
            .execution_options(synchronize_session=False)
        )
        if result.rowcount != 1:
            db.rollback()
            current = db.get(StudioAgent, agent_id)
            if current and current.status == "disabled":
                return _serialize(current, db)
            raise HTTPException(status_code=409, detail={
                "code": "agent_version_conflict",
                "current_version": current.version if current else None,
            })
        db.refresh(agent)
        _event(db, agent.id, "agent_disabled", {"from_status": before, "version": agent.version})
        db.commit()
        db.refresh(agent)
    return _serialize(agent, db)



def _money(value) -> Decimal:
    try:
        amount = Decimal(str(value))
    except Exception:
        raise HTTPException(status_code=422, detail={"code": "invalid_budget_amount"})
    if not amount.is_finite() or amount < 0:
        raise HTTPException(status_code=422, detail={"code": "invalid_budget_amount"})
    try:
        return amount.quantize(Decimal("0.00000001"))
    except Exception:
        raise HTTPException(status_code=422, detail={"code": "invalid_budget_amount"})


def _reservation_payload(row: AgentBudgetReservation, replayed: bool = False) -> dict:
    return {
        "id": row.id, "agent_id": row.agent_id,
        "period_start": row.period_start.isoformat(),
        "reserved_usd": float(row.reserved_usd),
        "actual_cost_usd": float(row.actual_cost_usd) if row.actual_cost_usd is not None else None,
        "status": row.status, "replayed": replayed,
        "created_at": row.created_at, "updated_at": row.updated_at,
    }


def reserve_agent_budget(db: Session, agent_id: str, idempotency_key: str,
                         request_hash: str, estimated_cost_usd) -> dict:
    """Reserve a conservative upper bound before any provider call is attempted."""
    if not idempotency_key or not 8 <= len(idempotency_key) <= 200:
        raise HTTPException(status_code=422, detail={"code": "invalid_idempotency_key"})
    if not re.fullmatch(r"[0-9a-f]{64}", request_hash or ""):
        raise HTTPException(status_code=422, detail={"code": "invalid_request_hash"})
    amount = _money(estimated_cost_usd)
    if amount <= 0:
        raise HTTPException(status_code=422, detail={"code": "invalid_budget_amount"})
    key_hash = hashlib.sha256(idempotency_key.encode("utf-8")).hexdigest()
    existing = db.scalar(select(AgentBudgetReservation).where(
        AgentBudgetReservation.idempotency_hash == key_hash
    ))
    if existing:
        if existing.request_hash != request_hash:
            raise HTTPException(status_code=409, detail={"code": "idempotency_key_conflict"})
        return _reservation_payload(existing, replayed=True)

    agent = db.scalar(select(StudioAgent).where(StudioAgent.id == agent_id).with_for_update())
    if agent is None:
        raise HTTPException(status_code=404, detail={"code": "agent_not_found"})
    if agent.status != "enabled":
        raise HTTPException(status_code=409, detail={"code": "agent_not_enabled"})
    if amount > Decimal(str(agent.max_cost_per_run_usd)):
        raise HTTPException(status_code=409, detail={"code": "agent_per_run_budget_exceeded"})
    provider = db.get(AIProvider, agent.provider_id) if agent.provider_id else None
    if provider is None or not provider.is_enabled or agent.model_id not in json.loads(provider.models_json):
        raise HTTPException(status_code=409, detail={"code": "agent_provider_model_unavailable"})

    now = _now()
    period = date(now.year, now.month, 1)
    usage_expr = case(
        (AgentBudgetReservation.status.in_(["reserved", "running"]), AgentBudgetReservation.reserved_usd),
        (AgentBudgetReservation.status.in_(["succeeded", "failed"]),
         func.coalesce(AgentBudgetReservation.actual_cost_usd, AgentBudgetReservation.reserved_usd)),
        else_=0,
    )
    used = db.scalar(select(func.coalesce(func.sum(usage_expr), 0)).where(
        AgentBudgetReservation.agent_id == agent_id,
        AgentBudgetReservation.period_start == period,
    )) or Decimal("0")
    if Decimal(str(used)) + amount > Decimal(str(agent.monthly_budget_usd)):
        raise HTTPException(status_code=409, detail={"code": "agent_monthly_budget_exceeded"})

    row = AgentBudgetReservation(
        id=str(uuid4()), agent_id=agent_id, idempotency_hash=key_hash,
        request_hash=request_hash, period_start=period, reserved_usd=amount,
        actual_cost_usd=None, status="reserved", created_at=now, updated_at=now,
    )
    db.add(row)
    try:
        db.flush()
        _event(db, agent_id, "budget_reserved", {"reservation_id": row.id, "reserved_usd": str(amount)})
        db.commit()
        db.refresh(row)
    except IntegrityError:
        db.rollback()
        raced = db.scalar(select(AgentBudgetReservation).where(
            AgentBudgetReservation.idempotency_hash == key_hash
        ))
        if raced and raced.request_hash == request_hash:
            return _reservation_payload(raced, replayed=True)
        raise HTTPException(status_code=409, detail={"code": "agent_budget_reservation_conflict"})
    return _reservation_payload(row)


def start_agent_budget_reservation(db: Session, reservation_id: str) -> dict:
    row = db.scalar(select(AgentBudgetReservation).where(
        AgentBudgetReservation.id == reservation_id
    ).with_for_update())
    if row is None:
        raise HTTPException(status_code=404, detail={"code": "agent_budget_reservation_not_found"})
    # Recover a previously started reservation using the same idempotency key.
    # The AI Gateway deduplicates the associated provider request independently.
    if row.status == "running":
        return _reservation_payload(row, replayed=True)
    if row.status != "reserved":
        raise HTTPException(status_code=409, detail={"code": "agent_budget_reservation_not_startable"})
    agent = db.get(StudioAgent, row.agent_id)
    provider = db.get(AIProvider, agent.provider_id) if agent and agent.provider_id else None
    if agent is None or agent.status != "enabled":
        raise HTTPException(status_code=409, detail={"code": "agent_not_enabled"})
    if provider is None or not provider.is_enabled or agent.model_id not in json.loads(provider.models_json):
        raise HTTPException(status_code=409, detail={"code": "agent_provider_model_unavailable"})
    row.status = "running"
    row.updated_at = _now()
    _event(db, row.agent_id, "budget_execution_started", {"reservation_id": row.id})
    db.commit()
    db.refresh(row)
    return _reservation_payload(row)


def settle_agent_budget_reservation(db: Session, reservation_id: str,
                                    actual_cost_usd, succeeded: bool = True) -> dict:
    row = db.get(AgentBudgetReservation, reservation_id)
    if row is None:
        raise HTTPException(status_code=404, detail={"code": "agent_budget_reservation_not_found"})
    actual = _money(actual_cost_usd)
    if actual > Decimal(str(row.reserved_usd)):
        raise HTTPException(status_code=409, detail={"code": "actual_cost_exceeds_reserved_budget"})
    target_status = "succeeded" if succeeded else "failed"
    if row.status in {"succeeded", "failed"}:
        # Accept exact settlement replays; never overwrite a settled ledger row.
        if row.status == target_status and row.actual_cost_usd == actual:
            return _reservation_payload(row, replayed=True)
        raise HTTPException(status_code=409, detail={"code": "agent_budget_reservation_already_settled"})
    if row.status != "running":
        raise HTTPException(status_code=409, detail={"code": "agent_budget_reservation_not_settleable"})
    row.actual_cost_usd = actual
    row.status = target_status
    row.updated_at = _now()
    _event(db, row.agent_id, "budget_settled", {
        "reservation_id": row.id, "actual_cost_usd": str(actual), "status": row.status,
    })
    db.commit()
    db.refresh(row)
    return _reservation_payload(row)


def release_agent_budget_reservation(db: Session, reservation_id: str) -> dict:
    row = db.get(AgentBudgetReservation, reservation_id)
    if row is None:
        raise HTTPException(status_code=404, detail={"code": "agent_budget_reservation_not_found"})
    if row.status != "reserved":
        raise HTTPException(status_code=409, detail={"code": "agent_budget_reservation_not_releasable"})
    row.status = "released"
    row.actual_cost_usd = Decimal("0")
    row.updated_at = _now()
    _event(db, row.agent_id, "budget_released", {"reservation_id": row.id})
    db.commit()
    db.refresh(row)
    return _reservation_payload(row)
