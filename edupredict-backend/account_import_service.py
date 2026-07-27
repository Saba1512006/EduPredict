import csv
import datetime as dt
import hashlib
import io
import json
import re
import sqlite3

from werkzeug.security import generate_password_hash
from werkzeug.utils import secure_filename

import database
from config import Config
from security import normalize_email, validate_email, validate_password


class AccountImportError(Exception):
    def __init__(self, code, message, status=400, details=None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
        self.details = details or {}


ACCOUNT_TYPES = {"teacher", "analyst"}
MIME_TYPES = {
    "text/csv",
    "application/csv",
    "application/vnd.ms-excel",
    "application/octet-stream",
}
HEADER_ALIASES = {
    "name": "full_name",
    "teacher_name": "full_name",
    "analyst_name": "full_name",
    "password": "temporary_password",
    "temp_password": "temporary_password",
    "employeeid": "employee_id",
    "teacher_id": "employee_id",
    "analystid": "analyst_id",
    "phone": "contact_number",
    "contact": "contact_number",
    "joining_date": "start_date",
    "employment_start": "start_date",
    "employment_start_date": "start_date",
    "subject": "primary_subject",
    "classes": "assigned_classes",
    "tasks": "assigned_tasks",
    "reports": "assigned_tasks",
    "notes": "profile_notes",
}
REQUIRED_COLUMNS = {
    "teacher": {"full_name", "email", "temporary_password", "employee_id", "department"},
    "analyst": {"full_name", "email", "temporary_password", "analyst_id", "department"},
}
ALLOWED_COLUMNS = {
    "teacher": REQUIRED_COLUMNS["teacher"] | {
        "department", "primary_subject", "assigned_classes", "contact_number",
        "start_date", "profile_notes", "notify_predictions", "notify_students",
        "notify_system",
    },
    "analyst": REQUIRED_COLUMNS["analyst"] | {
        "department", "status", "contact_number", "start_date", "access_scope",
        "assigned_tasks", "profile_notes", "notify_predictions", "notify_datasets",
        "notify_system",
    },
}


def _normalize_header(value):
    normalized = str(value or "").strip().lower()
    normalized = re.sub(r"[\s-]+", "_", normalized)
    normalized = re.sub(r"[^a-z0-9_]", "", normalized)
    return HEADER_ALIASES.get(normalized, normalized)


def _bounded(value, maximum, label, errors, required=False):
    result = str(value or "").strip()
    if required and not result:
        errors.append(f"{label} is required.")
    elif len(result) > maximum:
        errors.append(f"{label} must be {maximum} characters or fewer.")
    return result


def _boolean(value, default, label, errors):
    raw = str(value or "").strip().lower()
    if not raw:
        return default
    if raw in {"1", "true", "yes", "on"}:
        return True
    if raw in {"0", "false", "no", "off"}:
        return False
    errors.append(f"{label} must be true/false, yes/no, or 1/0.")
    return default


def _safe_row(row, row_number):
    return {
        "row_number": row_number,
        **{key: value for key, value in row.items() if key != "temporary_password"},
    }


def _read_upload(file_storage):
    original = str(getattr(file_storage, "filename", "") or "").strip()
    if not original or not original.lower().endswith(".csv"):
        raise AccountImportError(
            "UNSUPPORTED_FILE_TYPE", "Only .csv account-import files are supported.", status=400
        )
    mimetype = str(getattr(file_storage, "mimetype", "") or "").lower()
    if mimetype and mimetype not in MIME_TYPES:
        raise AccountImportError(
            "UNSUPPORTED_CONTENT_TYPE", "The selected file does not have an accepted CSV content type.", status=400
        )
    content = file_storage.stream.read(Config.MAX_ACCOUNT_IMPORT_BYTES + 1)
    if not content:
        raise AccountImportError("EMPTY_FILE", "The selected CSV file is empty.", status=400)
    if len(content) > Config.MAX_ACCOUNT_IMPORT_BYTES:
        raise AccountImportError(
            "FILE_TOO_LARGE",
            f"Account-import CSV files must be {Config.MAX_ACCOUNT_IMPORT_MB} MB or smaller.",
            status=413,
        )
    if b"\x00" in content:
        raise AccountImportError("INVALID_CSV", "The CSV contains unsupported null bytes.", status=400)
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise AccountImportError(
            "UNSUPPORTED_ENCODING", "Use UTF-8 or UTF-8 BOM encoding for account CSV files.", status=400
        )
    return {
        "original_filename": original,
        "safe_filename": secure_filename(original) or "accounts.csv",
        "file_size_bytes": len(content),
        "checksum": hashlib.sha256(content).hexdigest(),
        "text": text,
    }


def _parse_rows(upload, account_type):
    try:
        reader = csv.reader(io.StringIO(upload["text"], newline=""), strict=True)
        raw_headers = next(reader, None)
        if not raw_headers or not any(str(item).strip() for item in raw_headers):
            raise AccountImportError("MISSING_HEADER", "The CSV header row is missing.", status=422)
        normalized_headers = [_normalize_header(item) for item in raw_headers]
        if any(not item for item in normalized_headers):
            raise AccountImportError("EMPTY_HEADER", "Every CSV column must have a header.", status=422)
        duplicates = sorted({item for item in normalized_headers if normalized_headers.count(item) > 1})
        if duplicates:
            raise AccountImportError(
                "DUPLICATE_HEADERS", "The CSV contains duplicate normalized headers.", status=422,
                details={"duplicate_headers": duplicates},
            )
        missing = sorted(REQUIRED_COLUMNS[account_type] - set(normalized_headers))
        if missing:
            raise AccountImportError(
                "MISSING_REQUIRED_COLUMNS", "The account CSV is missing required columns.", status=422,
                details={"missing_required_columns": missing},
            )
        rows = []
        for row_number, values in enumerate(reader, start=2):
            if not any(str(value).strip() for value in values):
                continue
            if len(rows) >= Config.MAX_ACCOUNT_IMPORT_ROWS:
                raise AccountImportError(
                    "ROW_LIMIT_EXCEEDED",
                    f"Account imports are limited to {Config.MAX_ACCOUNT_IMPORT_ROWS} rows per CSV.",
                    status=413,
                )
            if len(values) != len(normalized_headers):
                rows.append((row_number, None, ["The row has a different number of columns than the header."]))
                continue
            rows.append((row_number, dict(zip(normalized_headers, values)), []))
    except csv.Error as error:
        raise AccountImportError("MALFORMED_CSV", f"The CSV structure is malformed near line {reader.line_num}.", status=400)

    mapped_aliases = [
        {"source": str(source).strip(), "normalized": normalized}
        for source, normalized in zip(raw_headers, normalized_headers)
        if _normalize_header(source) != re.sub(r"[^a-z0-9_]", "", re.sub(r"[\s-]+", "_", str(source).strip().lower()))
    ]
    return rows, raw_headers, normalized_headers, mapped_aliases


def _existing_values(account_type):
    conn = database.get_db_connection()
    try:
        emails = {row[0] for row in conn.execute("SELECT LOWER(email) FROM users")}
        table, identifier = ("teachers", "employee_id") if account_type == "teacher" else ("analysts", "analyst_id")
        identifiers = {str(row[0]).strip().lower() for row in conn.execute(f"SELECT {identifier} FROM {table}")}
        return emails, identifiers
    finally:
        conn.close()


def _validate_record(row, account_type, options):
    errors = []
    record = {
        "full_name": _bounded(row.get("full_name"), 255, "Full name", errors, required=True),
        "email": normalize_email(row.get("email")),
        "temporary_password": str(row.get("temporary_password") or ""),
        "department": _bounded(row.get("department"), 120, "Department", errors, required=True),
        "contact_number": _bounded(row.get("contact_number"), 32, "Contact number", errors),
        "start_date": _bounded(row.get("start_date"), 10, "Start date", errors),
        "profile_notes": _bounded(row.get("profile_notes"), 1000, "Profile notes", errors),
    }
    if not validate_email(record["email"]):
        errors.append("Email address is invalid.")
    valid_password, password_message = validate_password(record["temporary_password"])
    if not valid_password:
        errors.append(password_message + ".")
    if record["contact_number"] and not re.fullmatch(r"[+0-9() .-]{7,32}", record["contact_number"]):
        errors.append("Contact number must contain 7 to 32 phone characters.")
    if record["start_date"]:
        try:
            dt.date.fromisoformat(record["start_date"])
        except ValueError:
            errors.append("Start date must use YYYY-MM-DD format.")

    department_lookup = {
        item["name"].strip().lower(): item["name"]
        for item in options["departments"] if item.get("name")
    }
    canonical_department = department_lookup.get(record["department"].lower())
    if not canonical_department:
        errors.append("Department is not present in the recorded department list.")
    else:
        record["department"] = canonical_department

    preferences = {
        "email_predictions": _boolean(row.get("notify_predictions"), True, "Prediction notifications", errors),
        "email_system": _boolean(row.get("notify_system"), True, "System notifications", errors),
    }
    if account_type == "teacher":
        subject = _bounded(row.get("primary_subject"), 120, "Primary subject", errors)
        subject_lookup = {item["name"].strip().lower(): item["name"] for item in options["subjects"]}
        if subject and subject.lower() not in subject_lookup:
            errors.append("Primary subject is not present in the active course list.")
        subject = subject_lookup.get(subject.lower(), "")
        class_lookup = {item["value"]: item for item in options["classes"]}
        requested_classes = [
            value.strip() for value in re.split(r"[;,]", str(row.get("assigned_classes") or ""))
            if value.strip()
        ]
        invalid_classes = [value for value in requested_classes if value not in class_lookup]
        if invalid_classes:
            errors.append(
                "Assigned classes must use recorded class keys from the account form options."
            )
        class_assignments = [class_lookup[value] for value in dict.fromkeys(requested_classes) if value in class_lookup]
        record.update(
            employee_id=_bounded(row.get("employee_id"), 64, "Employee ID", errors, required=True),
            subject=subject,
            classes=", ".join(item["label"] for item in class_assignments),
            class_assignments=class_assignments,
        )
        preferences["email_students"] = _boolean(
            row.get("notify_students"), True, "Student notifications", errors
        )
    else:
        status = str(row.get("status") or "Active").strip().title()
        if status not in {"Active", "Inactive"}:
            errors.append("Status must be Active or Inactive.")
        access_scope = str(row.get("access_scope") or "department").strip().lower()
        if access_scope not in {"department", "all_authorized_datasets"}:
            errors.append("Access scope must be department or all_authorized_datasets.")
        record.update(
            analyst_id=_bounded(row.get("analyst_id"), 64, "Analyst ID", errors, required=True),
            status=status,
            access_scope=access_scope,
            assigned_tasks=_bounded(row.get("assigned_tasks"), 1000, "Assigned tasks", errors),
        )
        preferences["email_datasets"] = _boolean(
            row.get("notify_datasets"), True, "Dataset notifications", errors
        )
    record["notification_preferences_json"] = json.dumps(preferences, sort_keys=True)
    return record, errors


def _analyze(file_storage, account_type):
    account_type = str(account_type or "").strip().lower()
    if account_type not in ACCOUNT_TYPES:
        raise AccountImportError(
            "INVALID_ACCOUNT_TYPE", "Account type must be teacher or analyst.", status=400
        )
    upload = _read_upload(file_storage)
    parsed_rows, raw_headers, normalized_headers, mapped_aliases = _parse_rows(upload, account_type)
    options = database.get_account_form_options()
    existing_emails, existing_ids = _existing_values(account_type)
    identifier_key = "employee_id" if account_type == "teacher" else "analyst_id"
    seen_emails, seen_ids = set(), set()
    valid_records, rejected_rows, preview_rows = [], [], []
    duplicate_rows = existing_conflicts = 0

    for row_number, row, parse_errors in parsed_rows:
        if row is None:
            rejected_rows.append({"row_number": row_number, "data": {}, "reasons": parse_errors})
            continue
        record, errors = _validate_record(row, account_type, options)
        email_key = record["email"]
        identifier_value = str(record.get(identifier_key) or "").strip().lower()
        if email_key in seen_emails:
            errors.append("Duplicate email inside this CSV; the first occurrence is kept.")
            duplicate_rows += 1
        if identifier_value in seen_ids:
            errors.append(f"Duplicate {identifier_key} inside this CSV; the first occurrence is kept.")
            duplicate_rows += 1
        if email_key in existing_emails:
            errors.append("Email already exists in the database.")
            existing_conflicts += 1
        if identifier_value in existing_ids:
            errors.append(f"{identifier_key} already exists in the database.")
            existing_conflicts += 1
        seen_emails.add(email_key)
        seen_ids.add(identifier_value)
        safe = _safe_row(record, row_number)
        if errors:
            rejected_rows.append({"row_number": row_number, "data": safe, "reasons": errors})
        else:
            valid_records.append(record)
            if len(preview_rows) < Config.INGESTION_PREVIEW_ROWS:
                preview_rows.append(safe)

    unknown_columns = sorted(set(normalized_headers) - ALLOWED_COLUMNS[account_type])
    summary = {
        "account_type": account_type,
        "original_filename": upload["original_filename"],
        "safe_filename": upload["safe_filename"],
        "file_size_bytes": upload["file_size_bytes"],
        "checksum": upload["checksum"],
        "total_rows": len(parsed_rows),
        "valid_rows": len(valid_records),
        "invalid_rows": len(rejected_rows),
        "duplicate_rows": duplicate_rows,
        "existing_conflicts": existing_conflicts,
        "detected_columns": [str(value).strip() for value in raw_headers],
        "normalized_columns": normalized_headers,
        "mapped_aliases": mapped_aliases,
        "warnings": ([f"Ignored unsupported columns: {', '.join(unknown_columns)}"] if unknown_columns else []),
        "preview_rows": preview_rows,
        "rejected_rows": rejected_rows[: Config.INGESTION_PREVIEW_ROWS],
        "validation_status": "validated" if valid_records else "no_valid_rows",
    }
    return upload, valid_records, summary


def validate_account_import(file_storage, account_type):
    _upload, _valid_records, summary = _analyze(file_storage, account_type)
    return summary


def confirm_account_import(file_storage, account_type, expected_checksum, current_user, ip_address=None):
    upload, valid_records, summary = _analyze(file_storage, account_type)
    if not expected_checksum or upload["checksum"] != str(expected_checksum).strip().lower():
        raise AccountImportError(
            "CHECKSUM_MISMATCH", "The selected CSV changed after validation. Validate it again.", status=409
        )
    if not valid_records:
        raise AccountImportError(
            "NO_IMPORTABLE_ROWS", "No new valid accounts remain to import.", status=409,
            details={"summary": summary},
        )

    conn = database.get_db_connection()
    try:
        cursor = conn.cursor()
        for record in valid_records:
            hashed = generate_password_hash(record["temporary_password"])
            role = "faculty_teacher" if account_type == "teacher" else "analyst_agent"
            is_active = 1 if account_type == "teacher" or record["status"] == "Active" else 0
            cursor.execute(
                """
                INSERT INTO users
                    (email, password_hash, name, role, department, is_active,
                     contact_number, start_date, notification_preferences_json,
                     profile_notes, created_by_user_id, updated_by_user_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record["email"], hashed, record["full_name"], role,
                    record["department"], is_active, record["contact_number"] or None,
                    record["start_date"] or None, record["notification_preferences_json"],
                    record["profile_notes"] or None, current_user.get("id"), current_user.get("id"),
                ),
            )
            user_id = cursor.lastrowid
            if account_type == "teacher":
                cursor.execute(
                    """
                    INSERT INTO teachers
                        (user_id, employee_id, name, email, department, subject, classes, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                    """,
                    (
                        user_id, record["employee_id"], record["full_name"], record["email"],
                        record["department"], record["subject"], record["classes"],
                    ),
                )
                for assignment in record.get("class_assignments", []):
                    cursor.execute(
                        """
                        INSERT INTO teacher_class_assignments
                            (teacher_id, course_code, semester_id, section, room, assigned_by)
                        VALUES (?, ?, ?, ?, ?, ?)
                        """,
                        (
                            user_id, assignment["course_code"], assignment["semester_id"],
                            assignment["section"], assignment.get("room"), current_user["email"],
                        ),
                    )
            else:
                cursor.execute(
                    """
                    INSERT INTO analysts
                        (user_id, analyst_id, name, email, department, status,
                         access_scope, assigned_tasks, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                    """,
                    (
                        user_id, record["analyst_id"], record["full_name"], record["email"],
                        record["department"], record["status"], record["access_scope"],
                        record["assigned_tasks"],
                    ),
                )
        label = "Teachers" if account_type == "teacher" else "Analysts"
        cursor.execute(
            """
            INSERT INTO audit_trail (user_email, action_type, description, ip_address)
            VALUES (?, ?, ?, ?)
            """,
            (
                current_user["email"], f"Bulk Import {label}",
                f"Imported {len(valid_records)} {account_type} accounts from {upload['safe_filename']} "
                f"(checksum {upload['checksum'][:12]}...); {summary['invalid_rows']} rows rejected.",
                ip_address or "127.0.0.1",
            ),
        )
        conn.commit()
    except sqlite3.IntegrityError:
        conn.rollback()
        raise AccountImportError(
            "IMPORT_CONFLICT", "An account changed after validation. No accounts were imported; validate again.",
            status=409,
        )
    except Exception:
        conn.rollback()
        raise AccountImportError(
            "IMPORT_FAILED", "The account import failed and the complete transaction was rolled back.",
            status=500,
        )
    finally:
        conn.close()

    return {
        "account_type": account_type,
        "checksum": upload["checksum"],
        "inserted": len(valid_records),
        "rejected": summary["invalid_rows"],
        "total_rows": summary["total_rows"],
        "status": "completed",
    }
