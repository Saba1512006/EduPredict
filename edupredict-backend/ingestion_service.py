import csv
import hashlib
import io
import json
import math
import os
import re
import uuid
from datetime import date, datetime, timezone
from zipfile import BadZipFile

from openpyxl import load_workbook
from openpyxl.utils.exceptions import InvalidFileException

from sqlalchemy import func, select
from werkzeug.utils import secure_filename

from config import Config
from audit_service import add_event
from models import (
    AuditTrail,
    Dataset,
    IngestionAcademicRecord,
    IngestionAttendanceRecord,
    IngestionJob,
    IngestionLmsActivityRecord,
    IngestionOutcomeRecord,
    RejectedIngestionRow,
    StagedIngestionRow,
    Student,
    User,
)
from orm import get_session_factory, session_scope
from storage.artifacts import persist_dataset_artifacts, storage_record


CANONICAL_COLUMNS = (
    "student_id",
    "full_name",
    "email",
    "age",
    "gender",
    "course",
    "semester",
    "previous_score",
    "current_score",
    "failed_subjects",
    "assignment_completion_rate",
    "attendance_percentage",
    "lms_login_frequency",
    "average_session_duration",
    "engagement_score",
    "financial_support",
    "dropout_status",
    "retention_status",
)

GENERAL_REQUIRED_COLUMNS = ("student_id", "full_name", "course", "semester")
PREDICTION_READY_COLUMNS = (
    "student_id",
    "previous_score",
    "current_score",
    "failed_subjects",
    "assignment_completion_rate",
    "attendance_percentage",
    "lms_login_frequency",
    "average_session_duration",
    "engagement_score",
)

COLUMN_ALIASES = {
    "studentid": "student_id",
    "student_name": "full_name",
    "name": "full_name",
    "attendance": "attendance_percentage",
    "attendance_rate": "attendance_percentage",
    "assignment_rate": "assignment_completion_rate",
    "assignment_completion": "assignment_completion_rate",
    "lms_logins": "lms_login_frequency",
    "login_frequency": "lms_login_frequency",
    "session_duration": "average_session_duration",
    "failed_courses": "failed_subjects",
    "risk_target": "dropout_status",
}

GENDER_VALUES = {
    "m": "male",
    "male": "male",
    "f": "female",
    "female": "female",
    "nonbinary": "non_binary",
    "non_binary": "non_binary",
    "nb": "non_binary",
    "other": "other",
    "o": "other",
    "prefer_not_to_say": "prefer_not_to_say",
    "prefer_not_say": "prefer_not_to_say",
}

BOOLEAN_VALUES = {
    "1": True,
    "true": True,
    "yes": True,
    "y": True,
    "received": True,
    "0": False,
    "false": False,
    "no": False,
    "n": False,
    "none": False,
}

DROPOUT_VALUES = {
    "dropout": "dropped_out",
    "dropped_out": "dropped_out",
    "yes": "dropped_out",
    "1": "dropped_out",
    "retained": "retained",
    "no": "retained",
    "0": "retained",
}

RETENTION_VALUES = {
    "retained": "retained",
    "active": "retained",
    "yes": "retained",
    "1": "retained",
    "not_retained": "not_retained",
    "dropped_out": "not_retained",
    "dropout": "not_retained",
    "no": "not_retained",
    "0": "not_retained",
}

ALLOWED_MIME_TYPES = {
    "text/csv",
    "application/csv",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/plain",
    "application/octet-stream",
    "",
}

SOURCE_TYPES = {
    "csv_upload": "CSV Upload",
    "lms_csv_export": "LMS CSV Export",
    "api_csv": "API CSV Upload",
    "xlsx_upload": "Excel XLSX Upload",
    "lms_xlsx_export": "LMS XLSX Export",
    "api_xlsx": "API XLSX Upload",
}


class IngestionError(Exception):
    def __init__(self, code, message, status=400, details=None, data=None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
        self.details = details or {}
        self.data = data


def utc_now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def to_iso(value):
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat()


def json_dump(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def json_load(value, default=None):
    if not value:
        return default
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return default


def normalize_column_name(value):
    normalized = str(value or "").strip().lower()
    normalized = re.sub(r"[\s\-]+", "_", normalized)
    normalized = re.sub(r"[^a-z0-9_]", "", normalized)
    normalized = re.sub(r"_+", "_", normalized).strip("_")
    return normalized


def normalize_student_id(value):
    normalized = re.sub(r"\s+", "-", str(value or "").strip().upper())
    if not normalized:
        return None
    if len(normalized) > 64 or not re.fullmatch(r"[A-Z0-9._-]+", normalized):
        return None
    return normalized


def _error(code, reason):
    return {"code": code, "reason": reason}


def _parse_float(value, field, minimum=0, maximum=None):
    if value in (None, ""):
        return None, None
    try:
        parsed = float(str(value).strip())
    except (TypeError, ValueError):
        return None, _error(
            "INVALID_NUMERIC_VALUE", f"{field} must be a numeric value."
        )
    if not math.isfinite(parsed):
        return None, _error(
            "INVALID_NUMERIC_VALUE", f"{field} must be a finite numeric value."
        )
    if parsed < minimum or (maximum is not None and parsed > maximum):
        range_text = f"between {minimum} and {maximum}" if maximum is not None else f"at least {minimum}"
        return None, _error(
            "VALUE_OUT_OF_RANGE", f"{field} must be {range_text}."
        )
    return parsed, None


def _parse_integer(value, field, minimum=0, maximum=None):
    parsed, error = _parse_float(value, field, minimum, maximum)
    if error or parsed is None:
        return parsed, error
    if not parsed.is_integer():
        return None, _error(
            "INVALID_INTEGER_VALUE", f"{field} must be a whole number."
        )
    return int(parsed), None


def _normalize_choice(value, mapping, field, accepted):
    if value in (None, ""):
        return None, None
    key = normalize_column_name(value)
    if key not in mapping:
        return None, _error(
            "INVALID_CATEGORICAL_VALUE",
            f"{field} must use one of: {', '.join(accepted)}.",
        )
    return mapping[key], None


def _normalize_email(value):
    if value in (None, ""):
        return None
    email = str(value).strip().lower()
    if len(email) > 255 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        return None
    return email


def _safe_original_filename(filename):
    name = os.path.basename(str(filename or "").replace("\\", "/"))
    name = "".join(character for character in name if character.isprintable())
    return name[:255]


def _build_safe_filename(original_filename):
    cleaned = secure_filename(original_filename) or "dataset.csv"
    return f"{uuid.uuid4().hex[:10]}_{cleaned}"[:255]


def _base_summary(
    original_filename,
    safe_filename,
    file_size,
    checksum,
    source_type,
    change_log=None,
):
    return {
        "dataset_id": None,
        "ingestion_job_id": None,
        "original_filename": original_filename,
        "safe_filename": safe_filename,
        "file_size_bytes": file_size,
        "checksum": checksum,
        "source_type": source_type,
        "source_label": SOURCE_TYPES[source_type],
        "change_log": change_log,
        "version_number": None,
        "previous_dataset_id": None,
        "uploaded_by": None,
        "total_rows": 0,
        "valid_rows": 0,
        "invalid_rows": 0,
        "duplicate_rows": 0,
        "existing_record_conflicts": 0,
        "detected_columns": [],
        "normalized_columns": [],
        "mapped_aliases": [],
        "missing_required_columns": [],
        "missing_prediction_columns": list(PREDICTION_READY_COLUMNS),
        "prediction_ready": False,
        "missing_value_counts": {},
        "warnings": [],
        "preprocessing_log": [],
        "preview_rows": [],
        "rejected_row_preview": [],
        "validation_status": "validation_failed",
        "created_at": None,
        "validated_at": None,
    }


def _dataset_group_key(name):
    normalized = normalize_column_name(name)
    if normalized:
        return normalized[:255]
    return "dataset_" + hashlib.sha256(str(name).casefold().encode("utf-8")).hexdigest()[:24]


def _read_csv(content, summary):
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError as error:
        raise IngestionError(
            "UNSUPPORTED_ENCODING",
            "The CSV must use UTF-8 or UTF-8 with a byte-order mark.",
            status=400,
        ) from error

    if not text.strip():
        raise IngestionError("EMPTY_CSV", "The uploaded CSV is empty.", status=400)

    reader = csv.reader(io.StringIO(text, newline=""), strict=True)
    try:
        raw_headers = next(reader)
    except StopIteration as error:
        raise IngestionError("EMPTY_CSV", "The uploaded CSV is empty.", status=400) from error
    except csv.Error as error:
        raise IngestionError(
            "MALFORMED_CSV", "The CSV structure is malformed.", status=400
        ) from error

    detected_columns = [str(header).strip() for header in raw_headers]
    normalized_sources = [normalize_column_name(header) for header in raw_headers]
    canonical_headers = [COLUMN_ALIASES.get(name, name) for name in normalized_sources]
    summary["detected_columns"] = detected_columns
    summary["normalized_columns"] = canonical_headers
    summary["mapped_aliases"] = [
        {"source": detected_columns[index], "normalized": source, "canonical": canonical_headers[index]}
        for index, source in enumerate(normalized_sources)
        if source and source != canonical_headers[index]
    ]

    empty_headers = [index + 1 for index, value in enumerate(normalized_sources) if not value]
    if empty_headers:
        raise IngestionError(
            "EMPTY_HEADER",
            "Every CSV column must have a non-empty header.",
            status=422,
            details={"column_positions": empty_headers},
        )

    duplicate_headers = sorted(
        {header for header in canonical_headers if canonical_headers.count(header) > 1}
    )
    if duplicate_headers:
        raise IngestionError(
            "DUPLICATE_HEADERS",
            "The CSV contains duplicate or colliding column headers.",
            status=422,
            details={"duplicate_headers": duplicate_headers},
        )

    missing_required = [
        column for column in GENERAL_REQUIRED_COLUMNS if column not in canonical_headers
    ]
    missing_prediction = [
        column for column in PREDICTION_READY_COLUMNS if column not in canonical_headers
    ]
    summary["missing_required_columns"] = missing_required
    summary["missing_prediction_columns"] = missing_prediction
    summary["prediction_ready"] = not missing_prediction

    unknown_columns = [
        header for header in canonical_headers if header not in CANONICAL_COLUMNS
    ]
    if unknown_columns:
        summary["warnings"].append(
            "Unsupported columns are preserved in rejected-row context but are not ingested: "
            + ", ".join(unknown_columns)
        )
    if missing_prediction:
        summary["warnings"].append(
            "The file is valid for general ingestion but is not prediction-ready; missing: "
            + ", ".join(missing_prediction)
        )

    rows = []
    whitespace_trimmed_values = 0
    missing_counts = {header: 0 for header in canonical_headers if header in CANONICAL_COLUMNS}
    try:
        for physical_row_number, values in enumerate(reader, start=2):
            if not any(str(value).strip() for value in values):
                continue
            if len(rows) >= Config.MAX_DATASET_ROWS:
                raise IngestionError(
                    "DATASET_ROW_LIMIT_EXCEEDED",
                    f"The dataset exceeds the local limit of {Config.MAX_DATASET_ROWS} rows.",
                    status=422,
                    details={"max_rows": Config.MAX_DATASET_ROWS},
                )

            extra_values = values[len(canonical_headers):]
            padded = list(values[:len(canonical_headers)]) + [""] * max(
                0, len(canonical_headers) - len(values)
            )
            row_data = {}
            for index in range(len(canonical_headers)):
                raw_value = str(padded[index])
                clean_value = raw_value.strip()
                if raw_value != clean_value:
                    whitespace_trimmed_values += 1
                row_data[canonical_headers[index]] = clean_value
            for column in missing_counts:
                if not row_data.get(column):
                    missing_counts[column] += 1
            rows.append(
                {
                    "row_number": physical_row_number,
                    "data": row_data,
                    "extra_values": [str(value).strip() for value in extra_values if str(value).strip()],
                }
            )
    except csv.Error as error:
        raise IngestionError(
            "MALFORMED_CSV", "The CSV structure is malformed.", status=400
        ) from error

    if not rows:
        raise IngestionError(
            "EMPTY_CSV", "The CSV has a header but no data rows.", status=400
        )

    summary["total_rows"] = len(rows)
    summary["missing_value_counts"] = missing_counts
    summary["whitespace_trimmed_values"] = whitespace_trimmed_values
    if missing_required:
        raise IngestionError(
            "MISSING_REQUIRED_COLUMNS",
            "The uploaded dataset is missing required columns.",
            status=422,
            details={"missing_required_columns": missing_required},
        )
    return rows
def _read_xlsx(content, summary):
    """Convert one real XLSX worksheet to the existing validated tabular parser."""

    try:
        workbook = load_workbook(
            filename=io.BytesIO(content),
            read_only=True,
            data_only=False,
        )
    except (BadZipFile, InvalidFileException, OSError, ValueError, KeyError) as error:
        raise IngestionError(
            "MALFORMED_XLSX",
            "The XLSX workbook is unreadable or malformed.",
            status=400,
        ) from error

    try:
        if not workbook.sheetnames:
            raise IngestionError(
                "EMPTY_XLSX",
                "The XLSX workbook has no worksheets.",
                status=400,
            )
        worksheet = workbook.active
        if worksheet is None:
            raise IngestionError(
                "EMPTY_XLSX",
                "The XLSX workbook has no active worksheet.",
                status=400,
            )
        if len(workbook.sheetnames) > 1:
            summary["warnings"].append(
                f"Only the active worksheet '{worksheet.title}' was ingested; "
                f"{len(workbook.sheetnames) - 1} additional worksheet(s) were not read."
            )

        output = io.StringIO(newline="")
        writer = csv.writer(output, lineterminator="\n")
        wrote_any_value = False
        for row_index, values in enumerate(worksheet.iter_rows(values_only=True), start=1):
            if row_index > Config.MAX_DATASET_ROWS + 1:
                raise IngestionError(
                    "DATASET_ROW_LIMIT_EXCEEDED",
                    f"The dataset exceeds the local limit of {Config.MAX_DATASET_ROWS} rows.",
                    status=422,
                    details={"max_rows": Config.MAX_DATASET_ROWS},
                )
            if len(values) > 512:
                raise IngestionError(
                    "DATASET_COLUMN_LIMIT_EXCEEDED",
                    "An XLSX worksheet may contain at most 512 columns.",
                    status=422,
                    details={"max_columns": 512},
                )
            normalized_values = []
            for value in values:
                if value is None:
                    normalized = ""
                elif isinstance(value, (datetime, date)):
                    normalized = value.isoformat()
                elif isinstance(value, bool):
                    normalized = "true" if value else "false"
                else:
                    normalized = str(value)
                normalized_values.append(normalized)
                wrote_any_value = wrote_any_value or bool(normalized.strip())
            writer.writerow(normalized_values)

        if not wrote_any_value:
            raise IngestionError(
                "EMPTY_XLSX",
                "The XLSX worksheet is empty.",
                status=400,
            )
        summary["preprocessing_log"].append({
            "operation": "xlsx_worksheet_read",
            "affected_values": 0,
            "description": (
                f"Read worksheet '{worksheet.title}' and converted it to CSV rows; "
                "formula cells were preserved as their literal text."
            ),
            "worksheet": worksheet.title,
            "formula_cells": "preserved_as_text",
        })
        csv_bytes = output.getvalue().encode("utf-8")
    finally:
        workbook.close()

    return _read_csv(csv_bytes, summary)





def _load_existing_students(session, student_ids, emails):
    students = {}
    email_owners = {}
    unique_ids = sorted({student_id for student_id in student_ids if student_id})
    unique_emails = sorted({email for email in emails if email})
    for start in range(0, len(unique_ids), 500):
        batch = unique_ids[start:start + 500]
        for student in session.scalars(select(Student).where(Student.student_id.in_(batch))):
            students[student.student_id] = student
    for start in range(0, len(unique_emails), 500):
        batch = unique_emails[start:start + 500]
        for student in session.scalars(select(Student).where(func.lower(Student.email).in_(batch))):
            email_owners[student.email.lower()] = student.student_id
    return students, email_owners


def _validate_row(raw_row, existing_students, email_owners):
    source = raw_row["data"]
    errors = []
    normalized = {column: None for column in CANONICAL_COLUMNS}

    for field in GENERAL_REQUIRED_COLUMNS:
        if not source.get(field):
            errors.append(_error("MISSING_REQUIRED_VALUE", f"{field} is required."))

    student_id = normalize_student_id(source.get("student_id"))
    if source.get("student_id") and not student_id:
        errors.append(
            _error(
                "INVALID_STUDENT_ID",
                "student_id may contain only letters, numbers, dots, underscores and hyphens.",
            )
        )
    normalized["student_id"] = student_id
    normalized["full_name"] = source.get("full_name", "").strip() or None
    normalized["course"] = source.get("course", "").strip() or None
    normalized["semester"] = source.get("semester", "").strip() or None
    for field, maximum in (("full_name", 255), ("course", 255), ("semester", 64)):
        if normalized[field] and len(normalized[field]) > maximum:
            errors.append(
                _error("VALUE_TOO_LONG", f"{field} must be at most {maximum} characters.")
            )

    email = _normalize_email(source.get("email"))
    if source.get("email") and not email:
        errors.append(_error("INVALID_EMAIL", "email must be a valid email address."))
    normalized["email"] = email

    existing_student = existing_students.get(student_id) if student_id else None
    if student_id and not existing_student and not email:
        errors.append(
            _error(
                "EMAIL_REQUIRED_FOR_NEW_STUDENT",
                "email is required when student_id does not already exist.",
            )
        )
    if email and email in email_owners and email_owners[email] != student_id:
        errors.append(
            _error(
                "EMAIL_CONFLICT",
                "email already belongs to a different student record.",
            )
        )

    age, error = _parse_integer(
        source.get("age"), "age", Config.MIN_STUDENT_AGE, Config.MAX_STUDENT_AGE
    )
    normalized["age"] = age
    if error:
        errors.append(error)

    gender, error = _normalize_choice(
        source.get("gender"),
        GENDER_VALUES,
        "gender",
        ("male", "female", "non_binary", "other", "prefer_not_to_say"),
    )
    normalized["gender"] = gender
    if error:
        errors.append(error)

    for field in (
        "previous_score",
        "current_score",
        "assignment_completion_rate",
        "attendance_percentage",
        "engagement_score",
    ):
        value, error = _parse_float(source.get(field), field, 0, 100)
        normalized[field] = value
        if error:
            errors.append(error)

    for field in ("failed_subjects", "lms_login_frequency"):
        value, error = _parse_integer(source.get(field), field, 0)
        normalized[field] = value
        if error:
            errors.append(error)

    duration, error = _parse_float(
        source.get("average_session_duration"), "average_session_duration", 0
    )
    normalized["average_session_duration"] = duration
    if error:
        errors.append(error)

    financial_support, error = _normalize_choice(
        source.get("financial_support"),
        BOOLEAN_VALUES,
        "financial_support",
        ("yes", "no"),
    )
    normalized["financial_support"] = financial_support
    if error:
        errors.append(error)

    dropout_status, error = _normalize_choice(
        source.get("dropout_status"),
        DROPOUT_VALUES,
        "dropout_status",
        ("dropped_out", "retained"),
    )
    normalized["dropout_status"] = dropout_status
    if error:
        errors.append(error)

    retention_status, error = _normalize_choice(
        source.get("retention_status"),
        RETENTION_VALUES,
        "retention_status",
        ("retained", "not_retained"),
    )
    normalized["retention_status"] = retention_status
    if error:
        errors.append(error)

    if dropout_status and retention_status:
        consistent = (
            dropout_status == "retained" and retention_status == "retained"
        ) or (
            dropout_status == "dropped_out" and retention_status == "not_retained"
        )
        if not consistent:
            errors.append(
                _error(
                    "TARGET_VALUE_CONFLICT",
                    "dropout_status and retention_status contradict one another.",
                )
            )

    if raw_row["extra_values"]:
        errors.append(
            _error(
                "TOO_MANY_COLUMNS",
                "The row contains more values than the CSV header defines.",
            )
        )

    return normalized, errors, existing_student is not None


def _record_preprocessing_counts(counts, source, normalized):
    student_id = source.get("student_id")
    if student_id and normalized.get("student_id") and student_id != normalized["student_id"]:
        counts["identifiers_normalized"] += 1
    email = source.get("email")
    if email and normalized.get("email") and email != normalized["email"]:
        counts["emails_normalized"] += 1

    for field in ("gender", "financial_support", "dropout_status", "retention_status"):
        raw_value = source.get(field)
        normalized_value = normalized.get(field)
        if raw_value not in (None, "") and normalized_value is not None:
            comparable = str(normalized_value).lower()
            if isinstance(normalized_value, bool):
                comparable = "yes" if normalized_value else "no"
            if normalize_column_name(raw_value) != normalize_column_name(comparable):
                counts["categorical_values_normalized"] += 1

    for field in (
        "age",
        "previous_score",
        "current_score",
        "failed_subjects",
        "assignment_completion_rate",
        "attendance_percentage",
        "lms_login_frequency",
        "average_session_duration",
        "engagement_score",
    ):
        if source.get(field) not in (None, "") and normalized.get(field) is not None:
            counts["numeric_values_parsed"] += 1


def _preprocessing_log(summary, counts):
    optional_missing = sum(
        count
        for column, count in summary.get("missing_value_counts", {}).items()
        if column not in GENERAL_REQUIRED_COLUMNS
    )
    entries = (
        (
            "column_alias_mapping",
            len(summary.get("mapped_aliases", [])),
            "Recorded deterministic header aliases; no ambiguous column was guessed.",
        ),
        (
            "whitespace_trimming",
            summary.get("whitespace_trimmed_values", 0),
            "Trimmed leading or trailing whitespace from tabular cell values.",
        ),
        (
            "identifier_normalization",
            counts["identifiers_normalized"],
            "Normalized student identifiers to the documented safe format.",
        ),
        (
            "email_normalization",
            counts["emails_normalized"],
            "Normalized supplied email addresses to lowercase.",
        ),
        (
            "categorical_normalization",
            counts["categorical_values_normalized"],
            "Mapped documented gender, support and target labels to canonical values.",
        ),
        (
            "numeric_parsing",
            counts["numeric_values_parsed"],
            "Parsed valid numeric fields without converting invalid values to zero.",
        ),
        (
            "optional_missing_to_null",
            optional_missing,
            "Preserved missing optional values as null instead of inventing defaults.",
        ),
    )
    return list(summary.get("preprocessing_log") or []) + [
        {"operation": operation, "affected_values": affected, "description": description}
        for operation, affected, description in entries
    ]


def _audit(session, user_email, action, description, ip_address, **evidence):
    add_event(
        session,
        user_email=user_email,
        action=action,
        description=description,
        ip_address=ip_address,
        **evidence,
    )


def _apply_job_summary(dataset, job, summary, status):
    now = utc_now()
    dataset.row_count = summary["total_rows"]
    dataset.total_rows = summary["total_rows"]
    dataset.valid_rows = summary["valid_rows"]
    dataset.invalid_rows = summary["invalid_rows"]
    dataset.duplicate_rows = summary["duplicate_rows"]
    dataset.existing_record_conflicts = summary["existing_record_conflicts"]
    dataset.schema_json = json_dump(summary["normalized_columns"])
    dataset.validation_summary_json = json_dump(summary)
    dataset.status = status
    dataset.updated_at = now
    job.rows_received = summary["total_rows"]
    job.rows_accepted = summary["valid_rows"]
    job.rows_rejected = summary["invalid_rows"]
    job.duplicate_rows = summary["duplicate_rows"]
    job.existing_record_conflicts = summary["existing_record_conflicts"]
    job.validation_summary_json = json_dump(summary)
    job.status = status
    job.updated_at = now
    if status == "validated":
        dataset.validated_at = now
        job.validated_at = now
        summary["validated_at"] = to_iso(now)
        dataset.validation_summary_json = json_dump(summary)
        job.validation_summary_json = json_dump(summary)


def _create_dataset_and_job(
    session,
    current_user,
    original,
    safe_name,
    content,
    checksum,
    source_type,
    change_log=None,
):
    now = utc_now()
    job_key = f"ing-{uuid.uuid4().hex[:20]}"
    dataset_name = os.path.splitext(original)[0].strip() or "dataset"
    version_group_key = _dataset_group_key(dataset_name)
    previous = session.scalar(
        select(Dataset)
        .where(Dataset.version_group_key == version_group_key)
        .order_by(Dataset.version_number.desc(), Dataset.id.desc())
    )
    version_number = (previous.version_number or 1) + 1 if previous else 1
    dataset = Dataset(
        name=dataset_name,
        version=f"v{version_number}",
        version_group_key=version_group_key,
        version_number=version_number,
        previous_dataset_id=previous.id if previous else None,
        change_log=(str(change_log).strip()[:2000] if change_log else None),
        source_type=source_type,
        storage_uri=f"database://ingestion/{job_key}",
        checksum=checksum,
        original_filename=original,
        safe_filename=safe_name,
        file_size_bytes=len(content),
        status="uploaded",
        created_by_user_id=current_user["id"],
        updated_at=now,
    )
    session.add(dataset)
    session.flush()
    job = IngestionJob(
        job_key=job_key,
        dataset_id=dataset.id,
        requested_by_user_id=current_user["id"],
        source_uri=f"database://ingestion/{job_key}",
        source_type=source_type,
        original_filename=original,
        safe_filename=safe_name,
        checksum=checksum,
        file_size_bytes=len(content),
        status="uploaded",
        started_at=now,
        updated_at=now,
    )
    session.add(job)
    session.flush()
    dataset.status = "validating"
    job.status = "validating"
    session.flush()
    return dataset, job


def _check_repeated_checksum(session, checksum, current_user):
    query = select(IngestionJob).where(
        IngestionJob.checksum == checksum,
        IngestionJob.status.in_(("validated", "processing", "completed")),
    )
    if current_user["role"] != "super_admin":
        query = query.where(IngestionJob.requested_by_user_id == current_user["id"])
    existing = session.scalar(query.order_by(IngestionJob.created_at.desc()))
    if existing:
        raise IngestionError(
            "DUPLICATE_DATASET",
            "This exact file already has an active or completed ingestion job.",
            status=409,
            details={"existing_ingestion_job_id": existing.id, "status": existing.status},
        )


def validate_dataset_upload(
    file_storage,
    current_user,
    ip_address=None,
    source_type="csv_upload",
    change_log=None,
):
    source_type = str(source_type or "csv_upload").strip().lower()
    if source_type not in SOURCE_TYPES:
        raise IngestionError(
            "INVALID_SOURCE_TYPE",
            "Choose one of the documented CSV or XLSX source types.",
            status=400,
            details={"accepted_source_types": sorted(SOURCE_TYPES)},
        )
    if file_storage is None:
        raise IngestionError(
            "FILE_REQUIRED", "A CSV or XLSX file is required.", status=400
        )

    original = _safe_original_filename(file_storage.filename)
    if not original:
        raise IngestionError(
            "FILE_REQUIRED", "A CSV or XLSX file is required.", status=400
        )
    extension = os.path.splitext(original)[1].lower()
    if extension not in {".csv", ".xlsx"}:
        raise IngestionError(
            "UNSUPPORTED_FILE_TYPE",
            "Only .csv and .xlsx files are supported.",
            status=400,
        )
    if extension == ".xlsx":
        source_type = {
            "csv_upload": "xlsx_upload",
            "lms_csv_export": "lms_xlsx_export",
            "api_csv": "api_xlsx",
        }.get(source_type, source_type)
    elif source_type in {"xlsx_upload", "lms_xlsx_export", "api_xlsx"}:
        raise IngestionError(
            "SOURCE_TYPE_MISMATCH",
            "An XLSX source type cannot be used with a CSV file.",
            status=400,
        )

    mime_type = (file_storage.mimetype or "").lower()
    if mime_type not in ALLOWED_MIME_TYPES:
        raise IngestionError(
            "UNSUPPORTED_CONTENT_TYPE",
            "The uploaded file does not have a supported CSV/XLSX content type.",
            status=400,
            details={"content_type": mime_type},
        )

    content = file_storage.read()
    if not content:
        raise IngestionError("EMPTY_FILE", "The uploaded file is empty.", status=400)
    if len(content) > Config.MAX_DATASET_UPLOAD_BYTES:
        raise IngestionError(
            "FILE_TOO_LARGE",
            f"The upload exceeds the {Config.MAX_DATASET_UPLOAD_MB} MB limit.",
            status=413,
            details={"max_upload_mb": Config.MAX_DATASET_UPLOAD_MB},
        )
    if extension == ".csv" and b"\x00" in content:
        raise IngestionError(
            "BINARY_CONTENT_DETECTED",
            "The uploaded file contains binary content and is not a valid CSV.",
            status=400,
        )

    safe_name = _build_safe_filename(original)
    checksum = hashlib.sha256(content).hexdigest()
    summary = _base_summary(
        original,
        safe_name,
        len(content),
        checksum,
        source_type,
        change_log,
    )

    session = get_session_factory()()
    try:
        _check_repeated_checksum(session, checksum, current_user)
        dataset, job = _create_dataset_and_job(
            session,
            current_user,
            original,
            safe_name,
            content,
            checksum,
            source_type,
            change_log,
        )
        summary["dataset_id"] = dataset.id
        summary["ingestion_job_id"] = job.id
        summary["created_at"] = to_iso(job.created_at or utc_now())
        summary["version_number"] = dataset.version_number
        summary["previous_dataset_id"] = dataset.previous_dataset_id
        summary["uploaded_by"] = {
            "user_id": current_user["id"],
            "name": current_user.get("name") or current_user["email"],
            "email": current_user["email"],
            "role": current_user["role"],
        }
        _audit(
            session,
            current_user["email"],
            "Dataset Uploaded",
            f"Uploaded {original} as dataset {dataset.id} for validation.",
            ip_address,
            actor_user_id=current_user.get("id"),
            actor_role=current_user.get("role"),
            category="data_pipeline",
            event_status="completed",
            severity="low",
            entity_type="dataset",
            entity_id=dataset.id,
            entity_name=original,
            job_id=str(job.id),
            metadata={
                "dataset_id": dataset.id, "ingestion_job_id": job.id,
                "source_type": source_type, "file_size_bytes": len(content),
            },
        )

        try:
            rows = _read_xlsx(content, summary) if extension == ".xlsx" else _read_csv(content, summary)
        except IngestionError as error:
            summary["validation_status"] = "validation_failed"
            summary["warnings"].append(error.message)
            job.failure_reason = error.message
            job.error_message = error.code
            _apply_job_summary(dataset, job, summary, "validation_failed")
            _audit(
                session,
                current_user["email"],
                "Dataset Validation Failed",
                f"Dataset validation failed with {error.code} for dataset {dataset.id}.",
                ip_address,
                actor_user_id=current_user.get("id"),
                actor_role=current_user.get("role"),
                category="data_pipeline",
                event_status="failed",
                severity="high",
                entity_type="dataset",
                entity_id=dataset.id,
                entity_name=original,
                job_id=str(job.id),
                metadata={"dataset_id": dataset.id, "ingestion_job_id": job.id, "failure_code": error.code},
                notify_critical=True,
            )
            error.data = summary
            session.commit()
            raise

        candidate_ids = [normalize_student_id(row["data"].get("student_id")) for row in rows]
        candidate_emails = [_normalize_email(row["data"].get("email")) for row in rows]
        existing_students, email_owners = _load_existing_students(
            session, candidate_ids, candidate_emails
        )
        seen_valid_ids = set()
        preview_rows = []
        rejected_preview = []
        valid_rows = []
        rejected_rows = []
        duplicate_count = 0
        existing_conflicts = 0
        preprocessing_counts = {
            "identifiers_normalized": 0,
            "emails_normalized": 0,
            "categorical_values_normalized": 0,
            "numeric_values_parsed": 0,
        }

        for raw_row in rows:
            normalized, errors, existing_conflict = _validate_row(
                raw_row, existing_students, email_owners
            )
            _record_preprocessing_counts(
                preprocessing_counts, raw_row["data"], normalized
            )
            student_id = normalized.get("student_id")
            if student_id and student_id in seen_valid_ids:
                errors.append(
                    _error(
                        "DUPLICATE_STUDENT_ID",
                        "A previous valid row in this CSV already uses this student_id.",
                    )
                )
                duplicate_count += 1

            if not errors:
                seen_valid_ids.add(student_id)
                valid_rows.append(
                    {
                        "row_number": raw_row["row_number"],
                        "student_id": student_id,
                        "data": normalized,
                        "existing_conflict": existing_conflict,
                    }
                )
                if existing_conflict:
                    existing_conflicts += 1
            else:
                rejected_rows.append(
                    {
                        "row_number": raw_row["row_number"],
                        "student_id": student_id,
                        "row_data": raw_row["data"],
                        "error_codes": [error["code"] for error in errors],
                        "reasons": [error["reason"] for error in errors],
                    }
                )

            if len(preview_rows) < Config.INGESTION_PREVIEW_ROWS:
                preview_rows.append(
                    {
                        "row_number": raw_row["row_number"],
                        "data": normalized,
                        "valid": not errors,
                        "error_codes": [error["code"] for error in errors],
                        "reasons": [error["reason"] for error in errors],
                        "existing_record_conflict": existing_conflict,
                    }
                )
            if errors and len(rejected_preview) < Config.INGESTION_PREVIEW_ROWS:
                rejected_preview.append(rejected_rows[-1])

        for row in valid_rows:
            session.add(
                StagedIngestionRow(
                    ingestion_job_id=job.id,
                    row_number=row["row_number"],
                    student_id=row["student_id"],
                    normalized_data_json=json_dump(row["data"]),
                    existing_record_conflict=row["existing_conflict"],
                )
            )
        for row in rejected_rows:
            session.add(
                RejectedIngestionRow(
                    ingestion_job_id=job.id,
                    row_number=row["row_number"],
                    student_id=row["student_id"],
                    row_data_json=json_dump(row["row_data"]),
                    error_codes_json=json_dump(row["error_codes"]),
                    reasons_json=json_dump(row["reasons"]),
                )
            )

        summary.update(
            {
                "valid_rows": len(valid_rows),
                "invalid_rows": len(rejected_rows),
                "duplicate_rows": duplicate_count,
                "existing_record_conflicts": existing_conflicts,
                "preview_rows": preview_rows,
                "rejected_row_preview": rejected_preview,
                "validation_status": "validated" if valid_rows else "validation_failed",
            }
        )
        summary["preprocessing_log"] = _preprocessing_log(
            summary, preprocessing_counts
        )
        if rejected_rows:
            summary["warnings"].append(
                f"{len(rejected_rows)} row(s) were rejected and will not be ingested."
            )
        if existing_conflicts:
            summary["warnings"].append(
                "Existing student IDs will receive allowed profile updates and new immutable ingestion records."
            )

        final_status = summary["validation_status"]
        if final_status == "validation_failed":
            job.failure_reason = "No valid rows remain after validation."
            job.error_message = "NO_VALID_ROWS"
        _apply_job_summary(dataset, job, summary, final_status)
        _audit(
            session,
            current_user["email"],
            "Dataset Validated" if final_status == "validated" else "Dataset Validation Failed",
            (
                f"Dataset {dataset.id} validation completed: {len(valid_rows)} valid, "
                f"{len(rejected_rows)} rejected."
            ),
            ip_address,
            actor_user_id=current_user.get("id"),
            actor_role=current_user.get("role"),
            category="data_pipeline",
            event_status="completed" if final_status == "validated" else "failed",
            severity="low" if final_status == "validated" else "high",
            entity_type="dataset",
            entity_id=dataset.id,
            entity_name=original,
            job_id=str(job.id),
            metadata={
                "dataset_id": dataset.id, "ingestion_job_id": job.id,
                "valid_rows": len(valid_rows), "invalid_rows": len(rejected_rows),
                "duplicate_rows": duplicate_count,
            },
            notify_critical=final_status != "validated",
        )

        if final_status != "validated":
            session.commit()
            raise IngestionError(
                "NO_VALID_ROWS",
                "The CSV is readable but contains no valid rows to ingest.",
                status=422,
                details={"invalid_rows": len(rejected_rows)},
                data=summary,
            )
        session.commit()
        # External storage is deliberately outside the validation transaction.
        # A disabled or unavailable backend is recorded honestly and never
        # converts valid database validation into a failure.
        try:
            summary["storage"] = persist_dataset_artifacts(
                dataset.id,
                current_user=current_user,
                source_bytes=content,
                ip_address=ip_address,
            )
        except Exception:
            summary["storage"] = {
                "success": False,
                "storage_status": "failed",
                "error": "Dataset validation succeeded, but artifact storage could not be completed.",
            }
        return summary
    except IngestionError:
        session.rollback()
        raise
    except Exception as error:
        session.rollback()
        raise IngestionError(
            "VALIDATION_FAILED",
            "The dataset could not be validated safely.",
            status=500,
        ) from error
    finally:
        session.close()


def audit_rejected_upload(current_user, code, ip_address=None):
    with session_scope() as session:
        _audit(
            session,
            current_user["email"],
            "Dataset Upload Rejected",
            f"Dataset upload request was rejected with {code}.",
            ip_address,
        )


def _can_access(owner_id, current_user):
    return current_user["role"] == "super_admin" or owner_id == current_user["id"]


def _user_record(user):
    if not user:
        return None
    return {
        "user_id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role,
    }


def _dataset_record(dataset, include_summary=False, uploader=None):
    result = {
        "dataset_id": dataset.id,
        "uploader_user_id": dataset.created_by_user_id,
        "uploaded_by": _user_record(uploader),
        "original_filename": dataset.original_filename or dataset.name,
        "safe_filename": dataset.safe_filename,
        "checksum": dataset.checksum,
        "file_size_bytes": dataset.file_size_bytes,
        "total_rows": dataset.total_rows or dataset.row_count or 0,
        "valid_rows": dataset.valid_rows or 0,
        "invalid_rows": dataset.invalid_rows or 0,
        "duplicate_rows": dataset.duplicate_rows or 0,
        "existing_record_conflicts": dataset.existing_record_conflicts or 0,
        "status": dataset.status,
        "source_type": dataset.source_type,
        "source_label": SOURCE_TYPES.get(dataset.source_type, dataset.source_type or "Not recorded"),
        "version_number": dataset.version_number or 1,
        "version_label": f"v{dataset.version_number or 1}",
        "version_group_key": dataset.version_group_key,
        "previous_dataset_id": dataset.previous_dataset_id,
        "change_log": dataset.change_log,
        "created_at": to_iso(dataset.created_at),
        "validated_at": to_iso(dataset.validated_at),
        "completed_at": to_iso(dataset.completed_at),
        **storage_record(dataset),
    }
    if include_summary:
        result["validation_summary"] = json_load(dataset.validation_summary_json, {})
    return result


def _job_record(job, include_summary=False, requester=None):
    result = {
        "ingestion_job_id": job.id,
        "job_key": job.job_key,
        "dataset_id": job.dataset_id,
        "requested_by_user_id": job.requested_by_user_id,
        "requested_by": _user_record(requester),
        "original_filename": job.original_filename,
        "safe_filename": job.safe_filename,
        "checksum": job.checksum,
        "file_size_bytes": job.file_size_bytes,
        "status": job.status,
        "source_type": job.source_type,
        "source_label": SOURCE_TYPES.get(job.source_type, job.source_type or "Not recorded"),
        "total_rows": job.rows_received or 0,
        "valid_rows": job.rows_accepted or 0,
        "invalid_rows": job.rows_rejected or 0,
        "duplicate_rows": job.duplicate_rows or 0,
        "existing_record_conflicts": job.existing_record_conflicts or 0,
        "failure_reason": job.failure_reason,
        "created_at": to_iso(job.created_at),
        "validated_at": to_iso(job.validated_at),
        "completed_at": to_iso(job.completed_at),
    }
    if include_summary:
        result["validation_summary"] = json_load(job.validation_summary_json, {})
        result["result_summary"] = json_load(job.result_summary_json, None)
    return result


def list_datasets(current_user, limit=100, search=None, status=None, source_type=None):
    with session_scope() as session:
        query = select(Dataset).order_by(Dataset.created_at.desc()).limit(limit)
        if current_user["role"] != "super_admin":
            query = query.where(Dataset.created_by_user_id == current_user["id"])
        if search:
            query = query.where(func.lower(Dataset.original_filename).contains(str(search).strip().lower()))
        if status:
            query = query.where(Dataset.status == str(status).strip().lower())
        if source_type:
            query = query.where(Dataset.source_type == str(source_type).strip().lower())
        datasets = list(session.scalars(query))
        uploader_ids = {item.created_by_user_id for item in datasets if item.created_by_user_id}
        uploaders = {
            item.id: item for item in session.scalars(select(User).where(User.id.in_(uploader_ids)))
        } if uploader_ids else {}
        return [
            _dataset_record(dataset, uploader=uploaders.get(dataset.created_by_user_id))
            for dataset in datasets
        ]


def get_dataset(dataset_id, current_user):
    with session_scope() as session:
        dataset = session.get(Dataset, dataset_id)
        if not dataset:
            raise IngestionError("DATASET_NOT_FOUND", "Dataset not found.", status=404)
        if not _can_access(dataset.created_by_user_id, current_user):
            raise IngestionError("FORBIDDEN", "You cannot access this dataset.", status=403)
        return _dataset_record(
            dataset,
            include_summary=True,
            uploader=session.get(User, dataset.created_by_user_id) if dataset.created_by_user_id else None,
        )


def list_ingestion_jobs(current_user, limit=100, search=None, status=None, source_type=None):
    with session_scope() as session:
        query = select(IngestionJob).order_by(IngestionJob.created_at.desc()).limit(limit)
        if current_user["role"] != "super_admin":
            query = query.where(IngestionJob.requested_by_user_id == current_user["id"])
        if search:
            query = query.where(func.lower(IngestionJob.original_filename).contains(str(search).strip().lower()))
        if status:
            query = query.where(IngestionJob.status == str(status).strip().lower())
        if source_type:
            query = query.where(IngestionJob.source_type == str(source_type).strip().lower())
        jobs = list(session.scalars(query))
        requester_ids = {item.requested_by_user_id for item in jobs if item.requested_by_user_id}
        requesters = {
            item.id: item for item in session.scalars(select(User).where(User.id.in_(requester_ids)))
        } if requester_ids else {}
        return [
            _job_record(job, requester=requesters.get(job.requested_by_user_id))
            for job in jobs
        ]


def get_ingestion_job(job_id, current_user):
    with session_scope() as session:
        job = session.get(IngestionJob, job_id)
        if not job:
            raise IngestionError("INGESTION_JOB_NOT_FOUND", "Ingestion job not found.", status=404)
        if not _can_access(job.requested_by_user_id, current_user):
            raise IngestionError("FORBIDDEN", "You cannot access this ingestion job.", status=403)
        return _job_record(
            job,
            include_summary=True,
            requester=session.get(User, job.requested_by_user_id) if job.requested_by_user_id else None,
        )


def get_rejected_rows(job_id, current_user):
    with session_scope() as session:
        job = session.get(IngestionJob, job_id)
        if not job:
            raise IngestionError("INGESTION_JOB_NOT_FOUND", "Ingestion job not found.", status=404)
        if not _can_access(job.requested_by_user_id, current_user):
            raise IngestionError("FORBIDDEN", "You cannot access this ingestion job.", status=403)
        rows = session.scalars(
            select(RejectedIngestionRow)
            .where(RejectedIngestionRow.ingestion_job_id == job_id)
            .order_by(RejectedIngestionRow.row_number)
        )
        return [
            {
                "row_number": row.row_number,
                "student_id": row.student_id,
                "row_data": json_load(row.row_data_json, {}),
                "error_codes": json_load(row.error_codes_json, []),
                "reasons": json_load(row.reasons_json, []),
            }
            for row in rows
        ]


def protect_csv_cell(value):
    if value is None:
        return ""
    text = str(value)
    if text.lstrip().startswith(("=", "+", "-", "@")):
        return "'" + text
    return text


def rejected_rows_csv(job_id, current_user):
    rows = get_rejected_rows(job_id, current_user)
    data_columns = sorted({key for row in rows for key in row["row_data"].keys()})
    output = io.StringIO(newline="")
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(["row_number", *data_columns, "error_codes", "reasons"])
    for row in rows:
        writer.writerow(
            [
                row["row_number"],
                *[protect_csv_cell(row["row_data"].get(column)) for column in data_columns],
                protect_csv_cell("|".join(row["error_codes"])),
                protect_csv_cell("|".join(row["reasons"])),
            ]
        )
    return output.getvalue()


def _persist_normalized_row(session, job, dataset, staged_row):
    data = json_load(staged_row.normalized_data_json, {})
    student = session.scalar(select(Student).where(Student.student_id == staged_row.student_id))
    inserted = student is None
    if student is None:
        student = Student(
            student_id=staged_row.student_id,
            name=data["full_name"],
            email=data["email"],
            gender=data.get("gender"),
            age=data.get("age"),
            semester=data.get("semester"),
            attendance=(
                int(data["attendance_percentage"])
                if data.get("attendance_percentage") is not None
                and float(data["attendance_percentage"]).is_integer()
                else None
            ),
            lms_logins=data.get("lms_login_frequency"),
            status="Active",
        )
        session.add(student)
        session.flush()
    else:
        # Existing identity, email, status, GPA and unrelated history are never overwritten.
        student.name = data["full_name"]
        if data.get("gender") is not None:
            student.gender = data["gender"]
        if data.get("age") is not None:
            student.age = data["age"]
        student.semester = data["semester"]
        if data.get("lms_login_frequency") is not None:
            student.lms_logins = data["lms_login_frequency"]
        if data.get("attendance_percentage") is not None and float(
            data["attendance_percentage"]
        ).is_integer():
            student.attendance = int(data["attendance_percentage"])

    session.add(
        IngestionAcademicRecord(
            ingestion_job_id=job.id,
            dataset_id=dataset.id,
            student_id=student.student_id,
            row_number=staged_row.row_number,
            course=data["course"],
            semester=data["semester"],
            previous_score=data.get("previous_score"),
            current_score=data.get("current_score"),
            failed_subjects=data.get("failed_subjects"),
            assignment_completion_rate=data.get("assignment_completion_rate"),
        )
    )
    session.add(
        IngestionAttendanceRecord(
            ingestion_job_id=job.id,
            dataset_id=dataset.id,
            student_id=student.student_id,
            row_number=staged_row.row_number,
            attendance_percentage=data.get("attendance_percentage"),
        )
    )
    session.add(
        IngestionLmsActivityRecord(
            ingestion_job_id=job.id,
            dataset_id=dataset.id,
            student_id=student.student_id,
            row_number=staged_row.row_number,
            lms_login_frequency=data.get("lms_login_frequency"),
            average_session_duration=data.get("average_session_duration"),
            engagement_score=data.get("engagement_score"),
        )
    )
    session.add(
        IngestionOutcomeRecord(
            ingestion_job_id=job.id,
            dataset_id=dataset.id,
            student_id=student.student_id,
            row_number=staged_row.row_number,
            financial_support=data.get("financial_support"),
            dropout_status=data.get("dropout_status"),
            retention_status=data.get("retention_status"),
        )
    )
    return "inserted" if inserted else "updated"


def _mark_job_failed(job_id, current_user, safe_reason, ip_address):
    with session_scope() as session:
        job = session.get(IngestionJob, job_id)
        if not job or job.status == "completed":
            return
        dataset = session.get(Dataset, job.dataset_id)
        job.status = "failed"
        job.failure_reason = safe_reason
        job.error_message = "INGESTION_TRANSACTION_FAILED"
        job.completed_at = utc_now()
        job.updated_at = utc_now()
        if dataset:
            dataset.status = "failed"
            dataset.updated_at = utc_now()
        _audit(
            session,
            current_user["email"],
            "Dataset Ingestion Failed",
            f"Ingestion job {job_id} rolled back without partial records.",
            ip_address,
            actor_user_id=current_user.get("id"),
            actor_role=current_user.get("role"),
            category="data_pipeline",
            event_status="failed",
            severity="high",
            entity_type="ingestion_job",
            entity_id=job_id,
            entity_name=dataset.original_filename if dataset else None,
            job_id=str(job_id),
            metadata={"dataset_id": job.dataset_id, "rollback_complete": True},
            notify_critical=True,
        )


def confirm_ingestion(job_id, current_user, ip_address=None):
    try:
        with session_scope() as session:
            job = session.get(IngestionJob, job_id)
            if not job:
                raise IngestionError(
                    "INGESTION_JOB_NOT_FOUND", "Ingestion job not found.", status=404
                )
            if not _can_access(job.requested_by_user_id, current_user):
                raise IngestionError(
                    "FORBIDDEN", "You cannot confirm this ingestion job.", status=403
                )
            if job.status == "completed":
                raise IngestionError(
                    "INGESTION_ALREADY_COMPLETED",
                    "This ingestion job has already been completed.",
                    status=409,
                )
            if job.status != "validated":
                raise IngestionError(
                    "INVALID_INGESTION_STATE",
                    "Only a validated ingestion job can be confirmed.",
                    status=409,
                    details={"current_status": job.status},
                )

            dataset = session.get(Dataset, job.dataset_id)
            if not dataset:
                raise IngestionError(
                    "DATASET_NOT_FOUND", "The ingestion dataset no longer exists.", status=404
                )
            staged_rows = list(
                session.scalars(
                    select(StagedIngestionRow)
                    .where(StagedIngestionRow.ingestion_job_id == job.id)
                    .order_by(StagedIngestionRow.row_number)
                )
            )
            if not staged_rows:
                raise IngestionError(
                    "NO_VALIDATED_ROWS",
                    "This ingestion job has no validated rows to persist.",
                    status=409,
                )

            job.status = "processing"
            dataset.status = "processing"
            job.updated_at = utc_now()
            session.flush()

            result = {
                "ingestion_job_id": job.id,
                "dataset_id": dataset.id,
                "inserted": 0,
                "updated": 0,
                "skipped": 0,
                "rejected": job.rows_rejected or 0,
                "persisted_records": 0,
            }
            for staged_row in staged_rows:
                outcome = _persist_normalized_row(session, job, dataset, staged_row)
                result[outcome] += 1
                result["persisted_records"] += 1

            now = utc_now()
            job.status = "completed"
            job.result_summary_json = json_dump(result)
            job.completed_at = now
            job.updated_at = now
            job.failure_reason = None
            job.error_message = None
            dataset.status = "completed"
            dataset.completed_at = now
            dataset.updated_at = now
            _audit(
                session,
                current_user["email"],
                "Dataset Ingestion Completed",
                (
                    f"Ingestion job {job.id} completed: {result['inserted']} inserted, "
                    f"{result['updated']} updated, {result['rejected']} rejected."
                ),
                ip_address,
                actor_user_id=current_user.get("id"),
                actor_role=current_user.get("role"),
                category="data_pipeline",
                event_status="completed",
                severity="low",
                entity_type="ingestion_job",
                entity_id=job.id,
                entity_name=dataset.original_filename or dataset.name,
                job_id=str(job.id),
                metadata={"dataset_id": dataset.id, **result},
            )
            result["completed_at"] = to_iso(now)
            return result
    except IngestionError:
        raise
    except Exception as error:
        _mark_job_failed(
            job_id,
            current_user,
            "The database transaction failed and was rolled back.",
            ip_address,
        )
        raise IngestionError(
            "INGESTION_TRANSACTION_FAILED",
            "The ingestion transaction failed and no partial records were saved.",
            status=500,
        ) from error
