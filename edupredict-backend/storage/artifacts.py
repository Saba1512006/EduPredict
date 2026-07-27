from __future__ import annotations

import csv
import hashlib
import io
import json
from datetime import datetime, timezone

from sqlalchemy import select

from models import (
    AuditTrail,
    Dataset,
    DatasetArtifactPayload,
    IngestionJob,
    RejectedIngestionRow,
    StagedIngestionRow,
)
from orm import session_scope
from storage.core import StorageError, StorageUnavailableError
from storage.factory import get_storage


ARTIFACT_COLUMNS = (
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


def _utc_now():
    return datetime.now(timezone.utc)


def _iso(value):
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat()


def _json_load(value, default):
    if not value:
        return default
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return default


def _protect_csv_cell(value):
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    text = str(value)
    return "'" + text if text.lstrip().startswith(("=", "+", "-", "@")) else text


def _normalized_csv(staged_rows):
    output = io.StringIO(newline="")
    writer = csv.DictWriter(output, fieldnames=ARTIFACT_COLUMNS, lineterminator="\n")
    writer.writeheader()
    for staged in staged_rows:
        data = _json_load(staged.normalized_data_json, {})
        writer.writerow(
            {column: _protect_csv_cell(data.get(column)) for column in ARTIFACT_COLUMNS}
        )
    return output.getvalue().encode("utf-8")


def _rejected_csv(rejected_rows):
    row_data = [_json_load(row.row_data_json, {}) for row in rejected_rows]
    data_columns = sorted({key for data in row_data for key in data})
    output = io.StringIO(newline="")
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(["row_number", *data_columns, "error_codes", "reasons"])
    for rejected, data in zip(rejected_rows, row_data):
        error_codes = _json_load(rejected.error_codes_json, [])
        reasons = _json_load(rejected.reasons_json, [])
        writer.writerow(
            [
                rejected.row_number,
                *[_protect_csv_cell(data.get(column)) for column in data_columns],
                _protect_csv_cell("|".join(error_codes)),
                _protect_csv_cell("|".join(reasons)),
            ]
        )
    return output.getvalue().encode("utf-8")


def _audit(session, user_email, action, description, ip_address=None):
    session.add(
        AuditTrail(
            user_email=user_email,
            action_type=action,
            description=description,
            ip_address=ip_address,
        )
    )


def _can_access(dataset, current_user):
    return (
        current_user is None
        or current_user.get("role") == "super_admin"
        or dataset.created_by_user_id == current_user.get("id")
    )


def stage_source_payload(dataset_id, source_bytes, current_user=None):
    if not isinstance(source_bytes, (bytes, bytearray)):
        raise StorageError(
            "SOURCE_ARTIFACT_REQUIRED",
            "The original CSV bytes are required for storage retry.",
            409,
        )
    source_bytes = bytes(source_bytes)
    checksum = hashlib.sha256(source_bytes).hexdigest()
    with session_scope() as session:
        dataset = session.get(Dataset, dataset_id)
        if not dataset:
            raise StorageError("DATASET_NOT_FOUND", "Dataset not found.", 404)
        if not _can_access(dataset, current_user):
            raise StorageError("FORBIDDEN", "You cannot access this dataset.", 403)
        expected = dataset.checksum or dataset.source_checksum
        if expected and checksum != expected:
            raise StorageError(
                "SOURCE_CHECKSUM_MISMATCH",
                "The supplied original CSV does not match the dataset checksum.",
                409,
            )
        payload = session.scalar(
            select(DatasetArtifactPayload).where(
                DatasetArtifactPayload.dataset_id == dataset_id
            )
        )
        if payload is None:
            payload = DatasetArtifactPayload(
                dataset_id=dataset_id,
                original_csv_blob=source_bytes,
                source_checksum=checksum,
                source_size_bytes=len(source_bytes),
                updated_at=_utc_now(),
            )
            session.add(payload)
        else:
            payload.original_csv_blob = source_bytes
            payload.source_checksum = checksum
            payload.source_size_bytes = len(source_bytes)
            payload.updated_at = _utc_now()
        dataset.source_checksum = checksum
        if dataset.checksum is None:
            dataset.checksum = checksum
    return {"checksum": checksum, "size_bytes": len(source_bytes)}


def _record_failure(dataset_id, current_user, backend, status, message, integrity, ip_address):
    with session_scope() as session:
        dataset = session.get(Dataset, dataset_id)
        if not dataset:
            return
        dataset.storage_backend = backend
        dataset.storage_status = status
        dataset.storage_error = message
        dataset.storage_attempted_at = _utc_now()
        dataset.integrity_status = integrity
        email = (current_user or {}).get("email", "system@edupredict.local")
        _audit(
            session,
            email,
            "Dataset Storage Deferred",
            f"Dataset {dataset_id} storage status is {status}; database ingestion remains unchanged.",
            ip_address,
        )


def _load_artifact_source(dataset_id, current_user):
    with session_scope() as session:
        dataset = session.get(Dataset, dataset_id)
        if not dataset:
            raise StorageError("DATASET_NOT_FOUND", "Dataset not found.", 404)
        if not _can_access(dataset, current_user):
            raise StorageError("FORBIDDEN", "You cannot access this dataset.", 403)
        job = session.scalar(
            select(IngestionJob)
            .where(IngestionJob.dataset_id == dataset_id)
            .order_by(IngestionJob.created_at.desc())
        )
        if not job:
            raise StorageError(
                "INGESTION_JOB_NOT_FOUND",
                "No ingestion job is associated with this dataset.",
                404,
            )
        payload = session.scalar(
            select(DatasetArtifactPayload).where(
                DatasetArtifactPayload.dataset_id == dataset_id
            )
        )
        staged_rows = list(
            session.scalars(
                select(StagedIngestionRow)
                .where(StagedIngestionRow.ingestion_job_id == job.id)
                .order_by(StagedIngestionRow.row_number)
            )
        )
        rejected_rows = list(
            session.scalars(
                select(RejectedIngestionRow)
                .where(RejectedIngestionRow.ingestion_job_id == job.id)
                .order_by(RejectedIngestionRow.row_number)
            )
        )
        return {
            "dataset_id": dataset.id,
            "ingestion_job_id": job.id,
            "uploader_user_id": dataset.created_by_user_id,
            "original_filename": dataset.original_filename or dataset.name,
            "safe_filename": dataset.safe_filename or f"dataset_{dataset.id}.csv",
            "checksum": dataset.checksum,
            "file_size_bytes": dataset.file_size_bytes,
            "total_rows": dataset.total_rows or 0,
            "valid_rows": dataset.valid_rows or 0,
            "invalid_rows": dataset.invalid_rows or 0,
            "duplicate_rows": dataset.duplicate_rows or 0,
            "source_type": dataset.source_type,
            "version_number": dataset.version_number or 1,
            "previous_dataset_id": dataset.previous_dataset_id,
            "change_log": dataset.change_log,
            "created_at": dataset.created_at,
            "validated_at": dataset.validated_at,
            "validation_summary": _json_load(dataset.validation_summary_json, {}),
            "source_bytes": bytes(payload.original_csv_blob) if payload else None,
            "staged_rows": staged_rows,
            "rejected_rows": rejected_rows,
        }


def persist_dataset_artifacts(
    dataset_id,
    current_user=None,
    source_bytes=None,
    ip_address=None,
    storage=None,
):
    if source_bytes is not None:
        stage_source_payload(dataset_id, source_bytes, current_user=current_user)

    storage = storage or get_storage()
    backend = storage.selected_backend
    health = storage.health_check(force=True)
    if health["status"] == "disabled":
        message = "External storage is disabled by configuration."
        _record_failure(
            dataset_id, current_user, backend, "disabled", message, "unavailable", ip_address
        )
        return {"success": False, "storage_backend": backend, "storage_status": "disabled", "error": message}
    if health["status"] not in {"connected", "local_demo"}:
        message = health.get("error") or "The selected storage backend is unavailable."
        _record_failure(
            dataset_id, current_user, backend, "unavailable", message, "unavailable", ip_address
        )
        return {"success": False, "storage_backend": backend, "storage_status": "unavailable", "error": message}

    source = _load_artifact_source(dataset_id, current_user)
    if source["source_bytes"] is None:
        message = "The original CSV is not staged; supply the checksum-matching source file to retry."
        _record_failure(
            dataset_id, current_user, backend, "pending", message, "unavailable", ip_address
        )
        return {"success": False, "storage_backend": backend, "storage_status": "pending", "error": message, "code": "SOURCE_ARTIFACT_REQUIRED"}

    normalized_bytes = _normalized_csv(source["staged_rows"])
    rejected_bytes = _rejected_csv(source["rejected_rows"])
    source_checksum = hashlib.sha256(source["source_bytes"]).hexdigest()
    validated_checksum = hashlib.sha256(normalized_bytes).hexdigest()
    success_status = "local_demo" if backend == "local_demo" else "stored"
    prediction_ready = bool(source["validation_summary"].get("prediction_ready"))
    metadata = {
        "dataset_id": source["dataset_id"],
        "ingestion_job_id": source["ingestion_job_id"],
        "original_filename": source["original_filename"],
        "safe_filename": source["safe_filename"],
        "checksum": source_checksum,
        "file_size": len(source["source_bytes"]),
        "total_rows": source["total_rows"],
        "valid_rows": source["valid_rows"],
        "invalid_rows": source["invalid_rows"],
        "duplicate_rows": source["duplicate_rows"],
        "source_type": source["source_type"],
        "version_number": source["version_number"],
        "previous_dataset_id": source["previous_dataset_id"],
        "change_log": source["change_log"],
        "uploader_user_id": source["uploader_user_id"],
        "upload_time": _iso(source["created_at"]),
        "validation_time": _iso(source["validated_at"]),
        "storage_backend": backend,
        "storage_status": success_status,
        "prediction_ready": prediction_ready,
    }
    metadata_bytes = json.dumps(
        metadata, sort_keys=True, separators=(",", ":"), ensure_ascii=False
    ).encode("utf-8")
    paths = {
        "raw_storage_path": storage.paths.join(
            "raw", str(dataset_id), source["safe_filename"]
        ),
        "validated_storage_path": storage.paths.join(
            "validated", str(dataset_id), "validated.csv"
        ),
        "rejected_storage_path": storage.paths.join(
            "rejected", str(dataset_id), "rejected_rows.csv"
        ),
        "metadata_storage_path": storage.paths.join(
            "validated", str(dataset_id), "metadata.json"
        ),
    }
    artifacts = (
        (paths["raw_storage_path"], source["source_bytes"], source_checksum),
        (paths["validated_storage_path"], normalized_bytes, validated_checksum),
        (
            paths["rejected_storage_path"],
            rejected_bytes,
            hashlib.sha256(rejected_bytes).hexdigest(),
        ),
        (
            paths["metadata_storage_path"],
            metadata_bytes,
            hashlib.sha256(metadata_bytes).hexdigest(),
        ),
    )

    written_paths = []
    try:
        storage.ensure_project_directories()
        total_stored = 0
        for logical_path, content, expected_checksum in artifacts:
            result = storage.upload_bytes(content, logical_path)
            written_paths.append(logical_path)
            total_stored += int(result.get("size_bytes") or 0)
            if result.get("checksum") != expected_checksum:
                raise StorageError(
                    "STORAGE_CHECKSUM_MISMATCH",
                    "A stored artifact checksum did not match its source.",
                    409,
                )
    except StorageUnavailableError as error:
        for written_path in reversed(written_paths):
            try:
                if storage.exists(written_path):
                    storage.delete_path(written_path)
            except StorageError:
                pass
        _record_failure(
            dataset_id, current_user, backend, "unavailable", error.message, "unavailable", ip_address
        )
        return {"success": False, "storage_backend": backend, "storage_status": "unavailable", "error": error.message}
    except StorageError as error:
        for written_path in reversed(written_paths):
            try:
                if storage.exists(written_path):
                    storage.delete_path(written_path)
            except StorageError:
                pass
        _record_failure(
            dataset_id, current_user, backend, "failed", error.message, "mismatch", ip_address
        )
        return {"success": False, "storage_backend": backend, "storage_status": "failed", "error": error.message, "code": error.code}
    except Exception:
        for written_path in reversed(written_paths):
            try:
                if storage.exists(written_path):
                    storage.delete_path(written_path)
            except Exception:
                pass
        message = "Dataset artifacts could not be written to the selected storage backend."
        _record_failure(
            dataset_id, current_user, backend, "failed", message, "unavailable", ip_address
        )
        return {
            "success": False,
            "storage_backend": backend,
            "storage_status": "failed",
            "error": message,
            "code": "STORAGE_WRITE_FAILED",
        }

    stored_at = _utc_now()
    with session_scope() as session:
        dataset = session.get(Dataset, dataset_id)
        dataset.storage_backend = backend
        dataset.storage_status = success_status
        dataset.raw_storage_path = paths["raw_storage_path"]
        dataset.validated_storage_path = paths["validated_storage_path"]
        dataset.rejected_storage_path = paths["rejected_storage_path"]
        dataset.metadata_storage_path = paths["metadata_storage_path"]
        dataset.source_checksum = source_checksum
        dataset.validated_checksum = validated_checksum
        dataset.stored_size_bytes = total_stored
        dataset.storage_error = None
        dataset.storage_attempted_at = stored_at
        dataset.stored_at = stored_at
        dataset.integrity_status = "verified"
        email = (current_user or {}).get("email", "system@edupredict.local")
        _audit(
            session,
            email,
            "Dataset Artifacts Stored",
            f"Dataset {dataset_id} artifacts were verified in {storage.display_name}.",
            ip_address,
        )

    return {
        "success": True,
        "storage_backend": backend,
        "display_name": storage.display_name,
        "storage_status": success_status,
        "integrity_status": "verified",
        "source_checksum": source_checksum,
        "validated_checksum": validated_checksum,
        "stored_size_bytes": total_stored,
        "stored_at": _iso(stored_at),
        **paths,
    }


def storage_record(dataset):
    return {
        "storage_backend": dataset.storage_backend,
        "storage_status": dataset.storage_status or "pending",
        "raw_storage_path": dataset.raw_storage_path,
        "validated_storage_path": dataset.validated_storage_path,
        "rejected_storage_path": dataset.rejected_storage_path,
        "metadata_storage_path": dataset.metadata_storage_path,
        "source_checksum": dataset.source_checksum,
        "validated_checksum": dataset.validated_checksum,
        "stored_size_bytes": dataset.stored_size_bytes,
        "storage_error": dataset.storage_error,
        "storage_attempted_at": _iso(dataset.storage_attempted_at),
        "stored_at": _iso(dataset.stored_at),
        "integrity_status": dataset.integrity_status or "unverified",
    }
