"""Authenticated near-real-time educational event ingestion.

This is a synchronous event API backed by an append-only database ledger.  It
is not Kafka, Spark Streaming, or a distributed broker and never reports those
capabilities.
"""

import json
import math
import re
from datetime import date, datetime, timezone

from sqlalchemy import select, text

from config import Config
from models import (
    AcademicRecord,
    AuditTrail,
    EducationalEvent,
    LmsActivityRecord,
    Student,
)
from orm import session_scope


EVENT_TYPES = {"academic.record", "attendance.mark", "lms.activity"}
EVENT_KEY_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$")
ATTENDANCE_STATUSES = {"Present", "Absent", "Late", "Leave"}
ROLE_EVENT_TYPES = {
    "super_admin": EVENT_TYPES,
    "analyst_agent": {"academic.record", "lms.activity"},
    "faculty_teacher": {"attendance.mark"},
}


class EventIngestionError(Exception):
    def __init__(self, code, message, status=400, details=None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
        self.details = details or {}


def _utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _json_dump(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def _json_load(value):
    try:
        return json.loads(value or "{}")
    except (TypeError, ValueError):
        return {}


def _required_string(payload, field, max_length=255):
    value = str(payload.get(field) or "").strip()
    if not value:
        raise EventIngestionError(
            "MISSING_EVENT_FIELD",
            f"{field} is required.",
            status=422,
            details={"field": field},
        )
    if len(value) > max_length:
        raise EventIngestionError(
            "EVENT_FIELD_TOO_LONG",
            f"{field} exceeds {max_length} characters.",
            status=422,
            details={"field": field, "max_length": max_length},
        )
    return value


def _number(payload, field, minimum=None, maximum=None, integer=False, required=False):
    raw = payload.get(field)
    if raw in (None, ""):
        if required:
            raise EventIngestionError(
                "MISSING_EVENT_FIELD",
                f"{field} is required.",
                status=422,
                details={"field": field},
            )
        return None
    if isinstance(raw, bool):
        raise EventIngestionError(
            "INVALID_EVENT_NUMBER",
            f"{field} must be numeric.",
            status=422,
            details={"field": field},
        )
    try:
        value = int(raw) if integer else float(raw)
    except (TypeError, ValueError) as error:
        raise EventIngestionError(
            "INVALID_EVENT_NUMBER",
            f"{field} must be numeric.",
            status=422,
            details={"field": field},
        ) from error
    if not math.isfinite(float(value)):
        raise EventIngestionError(
            "INVALID_EVENT_NUMBER",
            f"{field} must be finite.",
            status=422,
            details={"field": field},
        )
    if minimum is not None and value < minimum:
        raise EventIngestionError(
            "EVENT_NUMBER_OUT_OF_RANGE",
            f"{field} must be at least {minimum}.",
            status=422,
            details={"field": field, "minimum": minimum},
        )
    if maximum is not None and value > maximum:
        raise EventIngestionError(
            "EVENT_NUMBER_OUT_OF_RANGE",
            f"{field} must be at most {maximum}.",
            status=422,
            details={"field": field, "maximum": maximum},
        )
    return value


def _parse_date(payload, field):
    raw = _required_string(payload, field, max_length=32)
    try:
        return date.fromisoformat(raw)
    except ValueError as error:
        raise EventIngestionError(
            "INVALID_EVENT_DATE",
            f"{field} must use YYYY-MM-DD.",
            status=422,
            details={"field": field},
        ) from error


def _student(session, student_id):
    student = session.scalar(select(Student).where(Student.student_id == student_id))
    if not student:
        raise EventIngestionError(
            "STUDENT_NOT_FOUND",
            "The event references an unknown student.",
            status=404,
            details={"student_id": student_id},
        )
    return student


def _reject_extra_fields(payload, allowed):
    extras = sorted(set(payload) - set(allowed))
    if extras:
        raise EventIngestionError(
            "UNSUPPORTED_EVENT_FIELDS",
            "The event payload contains unsupported fields.",
            status=422,
            details={"unsupported_fields": extras, "allowed_fields": sorted(allowed)},
        )


def _process_academic(session, payload):
    allowed = {
        "student_id", "course_code", "term", "credit_hours",
        "marks", "grade", "grade_points",
    }
    _reject_extra_fields(payload, allowed)
    student_id = _required_string(payload, "student_id", 64).upper()
    _student(session, student_id)
    course_code = _required_string(payload, "course_code", 64).upper()
    term = _required_string(payload, "term", 64)
    credit_hours = _number(payload, "credit_hours", minimum=0, maximum=30)
    marks = _number(payload, "marks", minimum=0, maximum=100)
    grade_points = _number(payload, "grade_points", minimum=0, maximum=4)
    grade = str(payload.get("grade") or "").strip().upper()[:8] or None

    record = session.scalar(
        select(AcademicRecord).where(
            AcademicRecord.student_id == student_id,
            AcademicRecord.course_code == course_code,
            AcademicRecord.term == term,
        )
    )
    action = "updated" if record else "inserted"
    if record is None:
        record = AcademicRecord(
            student_id=student_id,
            course_code=course_code,
            term=term,
            credit_hours=credit_hours if credit_hours is not None else 0,
        )
        session.add(record)
    elif credit_hours is not None:
        record.credit_hours = credit_hours
    if marks is not None:
        record.marks = marks
    if grade:
        record.grade = grade
    if grade_points is not None:
        record.grade_points = grade_points
    record.updated_at = _utcnow()
    return {"entity": "academic_record", "action": action, "student_id": student_id}


def _process_lms(session, payload):
    allowed = {
        "student_id", "activity_date", "login_count", "click_count",
        "minutes_active", "assignments_submitted",
    }
    _reject_extra_fields(payload, allowed)
    student_id = _required_string(payload, "student_id", 64).upper()
    _student(session, student_id)
    activity_date = _parse_date(payload, "activity_date")
    values = {
        field: _number(payload, field, minimum=0, integer=True)
        for field in (
            "login_count", "click_count", "minutes_active", "assignments_submitted"
        )
    }
    record = session.scalar(
        select(LmsActivityRecord).where(
            LmsActivityRecord.student_id == student_id,
            LmsActivityRecord.activity_date == activity_date,
        )
    )
    action = "updated" if record else "inserted"
    if record is None:
        record = LmsActivityRecord(
            student_id=student_id,
            activity_date=activity_date,
            login_count=values["login_count"] or 0,
            click_count=values["click_count"] or 0,
            minutes_active=values["minutes_active"] or 0,
            assignments_submitted=values["assignments_submitted"] or 0,
        )
        session.add(record)
    else:
        for field, value in values.items():
            if value is not None:
                setattr(record, field, value)
        record.updated_at = _utcnow()
    return {"entity": "lms_activity_record", "action": action, "student_id": student_id}


def _process_attendance(session, payload, user):
    allowed = {"session_id", "student_id", "status", "edit_reason"}
    _reject_extra_fields(payload, allowed)
    session_id = _number(payload, "session_id", minimum=1, integer=True, required=True)
    student_id = _required_string(payload, "student_id", 64).upper()
    _student(session, student_id)
    status = _required_string(payload, "status", 16).title()
    if status not in ATTENDANCE_STATUSES:
        raise EventIngestionError(
            "INVALID_ATTENDANCE_STATUS",
            "Attendance status must be Present, Absent, Late or Leave.",
            status=422,
        )
    attendance_session = session.execute(
        text(
            """
            SELECT id, teacher_id
              FROM attendance_sessions
             WHERE id = :session_id
            """
        ),
        {"session_id": session_id},
    ).mappings().first()
    if not attendance_session:
        raise EventIngestionError(
            "ATTENDANCE_SESSION_NOT_FOUND",
            "The attendance session does not exist.",
            status=404,
        )
    if (
        user["role"] == "faculty_teacher"
        and int(attendance_session["teacher_id"]) != int(user["id"])
    ):
        raise EventIngestionError(
            "FORBIDDEN",
            "Teachers may only stream marks for their own attendance sessions.",
            status=403,
        )

    existing = session.execute(
        text(
            """
            SELECT id
              FROM attendance_records
             WHERE session_id = :session_id AND student_id = :student_id
            """
        ),
        {"session_id": session_id, "student_id": student_id},
    ).mappings().first()
    edit_reason = str(payload.get("edit_reason") or "").strip()[:1000] or None
    if existing:
        session.execute(
            text(
                """
                UPDATE attendance_records
                   SET status = :status, marked_by = :marked_by,
                       marked_at = CURRENT_TIMESTAMP, edit_reason = :edit_reason
                 WHERE id = :record_id
                """
            ),
            {
                "status": status,
                "marked_by": user["email"],
                "edit_reason": edit_reason,
                "record_id": existing["id"],
            },
        )
        action = "updated"
    else:
        session.execute(
            text(
                """
                INSERT INTO attendance_records (
                    session_id, student_id, status, marked_by, edit_reason
                ) VALUES (
                    :session_id, :student_id, :status, :marked_by, :edit_reason
                )
                """
            ),
            {
                "session_id": session_id,
                "student_id": student_id,
                "status": status,
                "marked_by": user["email"],
                "edit_reason": edit_reason,
            },
        )
        action = "inserted"
    return {"entity": "attendance_record", "action": action, "student_id": student_id}


PROCESSORS = {
    "academic.record": _process_academic,
    "lms.activity": _process_lms,
}


def _serialize(event, duplicate=False):
    return {
        "id": event.id,
        "event_key": event.event_key,
        "event_type": event.event_type,
        "source": event.source,
        "payload": _json_load(event.payload_json),
        "status": event.status,
        "error_message": event.error_message,
        "received_by_user_id": event.received_by_user_id,
        "received_at": event.received_at.isoformat() if event.received_at else None,
        "processed_at": event.processed_at.isoformat() if event.processed_at else None,
        "duplicate": duplicate,
    }


def ingest_events(raw_events, user, ip_address=None):
    if not isinstance(raw_events, list) or not raw_events:
        raise EventIngestionError(
            "EVENTS_REQUIRED",
            "Provide a non-empty events array.",
            status=400,
        )
    if len(raw_events) > Config.MAX_REALTIME_EVENTS_PER_REQUEST:
        raise EventIngestionError(
            "EVENT_BATCH_TOO_LARGE",
            f"At most {Config.MAX_REALTIME_EVENTS_PER_REQUEST} events are allowed.",
            status=413,
        )
    allowed_types = ROLE_EVENT_TYPES.get(user.get("role"), set())
    if not allowed_types:
        raise EventIngestionError(
            "FORBIDDEN", "This role cannot ingest educational events.", status=403
        )

    results = []
    inserted = 0
    duplicates = 0
    with session_scope() as session:
        for envelope in raw_events:
            if not isinstance(envelope, dict):
                raise EventIngestionError(
                    "INVALID_EVENT", "Each event must be a JSON object.", status=422
                )
            extra_envelope = sorted(
                set(envelope) - {"event_key", "event_type", "source", "payload"}
            )
            if extra_envelope:
                raise EventIngestionError(
                    "UNSUPPORTED_EVENT_FIELDS",
                    "The event envelope contains unsupported fields.",
                    status=422,
                    details={"unsupported_fields": extra_envelope},
                )
            event_key = _required_string(envelope, "event_key", 128)
            if not EVENT_KEY_PATTERN.fullmatch(event_key):
                raise EventIngestionError(
                    "INVALID_EVENT_KEY",
                    "event_key may contain letters, numbers, dots, colons, underscores and hyphens.",
                    status=422,
                )
            event_type = _required_string(envelope, "event_type", 64).lower()
            if event_type not in EVENT_TYPES:
                raise EventIngestionError(
                    "UNSUPPORTED_EVENT_TYPE",
                    "The event type is not supported.",
                    status=422,
                    details={"supported_event_types": sorted(EVENT_TYPES)},
                )
            if event_type not in allowed_types:
                raise EventIngestionError(
                    "FORBIDDEN",
                    "This role cannot ingest the requested event type.",
                    status=403,
                    details={"allowed_event_types": sorted(allowed_types)},
                )
            source = _required_string(envelope, "source", 128)
            payload = envelope.get("payload")
            if not isinstance(payload, dict):
                raise EventIngestionError(
                    "INVALID_EVENT_PAYLOAD",
                    "payload must be a JSON object.",
                    status=422,
                )

            existing = session.scalar(
                select(EducationalEvent).where(EducationalEvent.event_key == event_key)
            )
            if existing:
                results.append(_serialize(existing, duplicate=True))
                duplicates += 1
                continue

            event = EducationalEvent(
                event_key=event_key,
                event_type=event_type,
                source=source,
                payload_json=_json_dump(payload),
                status="received",
                received_by_user_id=user["id"],
            )
            session.add(event)
            session.flush()

            if event_type == "attendance.mark":
                outcome = _process_attendance(session, payload, user)
            else:
                outcome = PROCESSORS[event_type](session, payload)
            event.status = "processed"
            event.processed_at = _utcnow()
            event.error_message = None
            session.add(
                AuditTrail(
                    user_email=user["email"],
                    action_type="Educational Event Processed",
                    description=(
                        f"Processed {event_type} event {event_key} from {source}; "
                        f"{outcome['entity']} {outcome['action']} for {outcome['student_id']}."
                    ),
                    ip_address=ip_address,
                )
            )
            session.flush()
            results.append(_serialize(event))
            inserted += 1

    return {
        "events": results,
        "received": len(raw_events),
        "processed": inserted,
        "duplicates": duplicates,
        "processing_mode": "synchronous_database_event_processing",
        "distributed_streaming": False,
        "message_broker": None,
    }


def list_events(user, limit=100):
    limit = min(500, max(1, int(limit or 100)))
    with session_scope() as session:
        query = select(EducationalEvent)
        if user.get("role") == "faculty_teacher":
            query = query.where(EducationalEvent.received_by_user_id == user["id"])
        events = session.scalars(
            query.order_by(EducationalEvent.received_at.desc(), EducationalEvent.id.desc())
            .limit(limit)
        ).all()
        return [_serialize(event) for event in events]

