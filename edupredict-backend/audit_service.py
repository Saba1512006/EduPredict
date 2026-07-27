"""Canonical, database-backed audit evidence writer."""

from __future__ import annotations

import json
from datetime import date, datetime

from sqlalchemy import func, select

from models import AuditTrail, Notification, User
from orm import session_scope


CATEGORIES = {"identity", "academic", "data_pipeline", "support", "system"}
EVENT_STATUSES = {"queued", "running", "completed", "failed", "denied", "cancelled", "recorded"}
SEVERITIES = {"low", "medium", "high"}
SENSITIVE_KEYS = {"password", "password_hash", "token", "authorization", "secret", "jwt", "api_key"}


def infer_category(action: str) -> str:
    value = str(action or "").lower()
    groups = (
        ("academic", ("attendance", "grade", "mark", "enroll", "course", "assignment")),
        ("data_pipeline", ("dataset", "ingestion", "storage", "mapreduce", "training", "model", "prediction", "alert")),
        ("support", ("support", "feedback", "intervention", "leave")),
        ("identity", ("user", "teacher", "student", "analyst", "session", "login", "password", "access")),
    )
    for category, markers in groups:
        if any(marker in value for marker in markers):
            return category
    return "system"


def _safe_value(value):
    if isinstance(value, dict):
        return {
            str(key): _safe_value(item)
            for key, item in value.items()
            if str(key).strip().lower() not in SENSITIVE_KEYS
        }
    if isinstance(value, (list, tuple, set)):
        return [_safe_value(item) for item in value]
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    return str(value)


def _json(value):
    if value in (None, {}, []):
        return None
    return json.dumps(_safe_value(value), ensure_ascii=False, sort_keys=True)


def add_event(
    session,
    *,
    user_email: str,
    action: str,
    description: str,
    actor_user_id=None,
    actor_role=None,
    category=None,
    event_status="recorded",
    severity="low",
    entity_type=None,
    entity_id=None,
    entity_name=None,
    job_id=None,
    metadata=None,
    changed_fields=None,
    ip_address=None,
    user_agent=None,
    notify_critical=False,
):
    normalized_email = str(user_email or "unknown").strip().lower()[:255]
    if actor_user_id is None or not actor_role:
        actor = session.scalar(select(User).where(func.lower(User.email) == normalized_email))
        if actor:
            actor_user_id = actor.id
            actor_role = actor.role
    category = category if category in CATEGORIES else infer_category(action)
    event_status = event_status if event_status in EVENT_STATUSES else "recorded"
    severity = severity if severity in SEVERITIES else "low"
    event = AuditTrail(
        user_email=normalized_email,
        action_type=str(action or "Recorded event")[:255],
        description=str(description or "No additional details were recorded."),
        ip_address=str(ip_address or "")[:64] or None,
        actor_user_id=actor_user_id,
        actor_role=str(actor_role or "")[:50] or None,
        category=category,
        event_status=event_status,
        severity=severity,
        entity_type=str(entity_type or "")[:64] or None,
        entity_id=str(entity_id or "")[:128] or None,
        entity_name=str(entity_name or "")[:255] or None,
        job_id=str(job_id or "")[:128] or None,
        metadata_json=_json(metadata),
        changed_fields_json=_json(changed_fields),
        user_agent=str(user_agent or "")[:512] or None,
    )
    session.add(event)
    if notify_critical and severity == "high" and event_status in {"failed", "denied"}:
        title = f"{action}: {event_status.title()}"
        body = str(description or "A critical audit event was recorded.")[:1000]
        for administrator in session.scalars(
            select(User).where(User.role == "super_admin", User.is_active.is_(True))
        ):
            session.add(Notification(
                user_id=administrator.id,
                category="audit",
                title=title[:255],
                body=body,
                action_url="/admin/audit?severity=high",
            ))
    return event


def record_event(**kwargs):
    with session_scope() as session:
        event = add_event(session, **kwargs)
        session.flush()
        return event.id

