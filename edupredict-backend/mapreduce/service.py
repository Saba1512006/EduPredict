"""Genuine Hadoop Streaming and explicitly labelled local simulation service."""

from __future__ import annotations

import io
import json
import os
import re
import shlex
import shutil
import subprocess
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

import requests
from sqlalchemy import select

from audit_service import add_event
from config import Config
from mapreduce.engagement_mapper import run_mapper_stream
from mapreduce.engagement_reducer import run_reducer_stream
from models import Dataset, MapReduceJob, User
from orm import session_scope
from storage.core import StorageError
from storage.factory import get_storage


JOB_TYPE = "student_engagement_risk_aggregation"
VALID_REQUESTED_MODES = {"auto", "hadoop", "local_simulation"}
ACTIVE_STATUSES = {"queued", "running"}
FINAL_STATUSES = {"completed", "failed", "cancelled"}
REMOTE_COMMAND_TOKEN = re.compile(r"^[A-Za-z0-9_./\\:-]+$")
def _audit_job_event(session, job, dataset, action, event_status, severity="low", metadata=None):
    actor = session.get(User, job.requested_by_user_id) if job.requested_by_user_id else None
    add_event(
        session,
        user_email=actor.email if actor else "system@edupredict.local",
        actor_user_id=actor.id if actor else None,
        actor_role=actor.role if actor else None,
        action=action,
        description=(
            f"{action} for {job.job_id} using dataset {dataset.id}; "
            f"execution mode {job.execution_mode}."
        ),
        category="data_pipeline",
        event_status=event_status,
        severity=severity,
        entity_type="mapreduce_job",
        entity_id=job.job_id,
        entity_name=job.name,
        job_id=job.job_id,
        metadata={
            "dataset_id": dataset.id,
            "dataset_name": dataset.original_filename or dataset.name,
            "input_path": job.input_path,
            "output_path": job.output_path,
            "execution_mode": job.execution_mode,
            **(metadata or {}),
        },
        notify_critical=event_status == "failed",
    )




class MapReduceServiceError(Exception):
    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


@dataclass(frozen=True)
class MapReduceSettings:
    hadoop_enabled: bool
    hadoop_executable: str
    streaming_jar: str
    streaming_python: str
    output_base_path: str
    local_simulation_enabled: bool
    timeout_seconds: int
    preview_rows: int
    max_log_chars: int
    hadoop_conf_dir: str = ""
    yarn_url: str = ""
    yarn_timeout_seconds: int = 5

    @classmethod
    def from_config(cls, config=Config):
        return cls(
            hadoop_enabled=bool(config.HADOOP_MAPREDUCE_ENABLED),
            hadoop_executable=str(config.HADOOP_EXECUTABLE or "").strip(),
            streaming_jar=str(config.HADOOP_STREAMING_JAR or "").strip(),
            streaming_python=str(config.HADOOP_STREAMING_PYTHON or "").strip(),
            output_base_path=str(config.HADOOP_MAPREDUCE_BASE_PATH or "").strip(),
            local_simulation_enabled=bool(config.MAPREDUCE_LOCAL_SIMULATION_ENABLED),
            timeout_seconds=int(config.MAPREDUCE_TIMEOUT_SECONDS),
            preview_rows=int(config.MAPREDUCE_OUTPUT_PREVIEW_ROWS),
            max_log_chars=int(config.MAPREDUCE_MAX_LOG_CHARS),
            hadoop_conf_dir=str(config.HADOOP_CONF_DIR or "").strip(),
            yarn_url=str(config.HADOOP_YARN_URL or "").strip().rstrip("/"),
            yarn_timeout_seconds=int(config.HADOOP_YARN_TIMEOUT_SECONDS),
        )

    def validate_common(self, storage):
        if self.timeout_seconds < 5:
            raise MapReduceServiceError(
                "INVALID_MAPREDUCE_CONFIGURATION",
                "The MapReduce timeout must be at least five seconds.",
                503,
            )
        if not 1 <= self.preview_rows <= 100:
            raise MapReduceServiceError(
                "INVALID_MAPREDUCE_CONFIGURATION",
                "The output preview row limit is invalid.",
                503,
            )
        storage.paths.normalize(self.output_base_path)
        if not self.streaming_python or not REMOTE_COMMAND_TOKEN.fullmatch(
            self.streaming_python
        ):
            raise MapReduceServiceError(
                "INVALID_MAPREDUCE_CONFIGURATION",
                "The configured Hadoop Streaming Python command is unsafe.",
                503,
            )
        if self.hadoop_conf_dir:
            conf_dir = _resolve_project_path(self.hadoop_conf_dir)
            if not conf_dir.is_dir():
                raise MapReduceServiceError(
                    "INVALID_MAPREDUCE_CONFIGURATION",
                    "The configured Hadoop client configuration directory was not found.",
                    503,
                )
        if self.yarn_timeout_seconds < 1:
            raise MapReduceServiceError(
                "INVALID_MAPREDUCE_CONFIGURATION",
                "The YARN health timeout must be at least one second.",
                503,
            )


def _utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _iso(value):
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat()


def _safe_json(value, fallback):
    if not value:
        return fallback
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return fallback


def _safe_log(value: str | None, settings: MapReduceSettings) -> str:
    text = str(value or "").replace("\x00", "")
    sensitive_paths = [
        settings.streaming_jar,
        settings.hadoop_executable,
        os.environ.get("HADOOP_HOME"),
    ]
    if settings.hadoop_conf_dir:
        sensitive_paths.append(str(_resolve_project_path(settings.hadoop_conf_dir)))
    resolved_executable = _resolve_local_executable(settings.hadoop_executable)
    if resolved_executable:
        sensitive_paths.append(str(Path(resolved_executable).parent))
    for sensitive_path in sensitive_paths:
        if sensitive_path and ("/" in sensitive_path or "\\" in sensitive_path):
            text = text.replace(str(sensitive_path), "[configured Hadoop path]")
    return text[: settings.max_log_chars]


def _duration_seconds(job: MapReduceJob):
    if job.started_at and job.completed_at:
        return round((job.completed_at - job.started_at).total_seconds(), 3)
    try:
        return float(str(job.duration).rstrip("s")) if job.duration else None
    except ValueError:
        return None


def _dataset_reference(dataset: Dataset | None) -> dict | None:
    if dataset is None:
        return None
    return {
        "id": dataset.id,
        "name": dataset.original_filename or dataset.name,
        "version": dataset.version,
        "source_type": dataset.source_type,
        "total_rows": int(dataset.total_rows or 0),
        "valid_rows": int(dataset.valid_rows or 0),
        "invalid_rows": int(dataset.invalid_rows or 0),
        "duplicate_rows": int(dataset.duplicate_rows or 0),
        "storage_backend": dataset.storage_backend,
        "storage_status": dataset.storage_status,
        "integrity_status": dataset.integrity_status,
        "validated_storage_path": dataset.validated_storage_path,
        "validated_at": _iso(dataset.validated_at),
        "completed_at": _iso(dataset.completed_at),
    }


def _job_monitoring(job: MapReduceJob, telemetry: dict | None = None) -> dict:
    status = str(job.status or "unknown").lower()
    if status == "completed" and bool(job.verified_execution):
        return {
            "source": "verified_job_result",
            "progress_percent": 100.0,
            "application_id": None,
            "yarn_state": "FINISHED",
            "final_status": "SUCCEEDED",
        }
    if telemetry:
        return {
            "source": "yarn_resourcemanager",
            "progress_percent": telemetry.get("progress_percent"),
            "application_id": telemetry.get("application_id"),
            "yarn_state": telemetry.get("yarn_state"),
            "final_status": telemetry.get("final_status"),
            "queue": telemetry.get("queue"),
            "allocated_vcores": telemetry.get("allocated_vcores"),
            "allocated_memory_mb": telemetry.get("allocated_memory_mb"),
            "elapsed_time_ms": telemetry.get("elapsed_time_ms"),
        }
    return {
        "source": "database_job_record",
        "progress_percent": None,
        "application_id": None,
        "yarn_state": None,
        "final_status": None,
    }


def serialize_job(
    job: MapReduceJob,
    include_logs: bool = True,
    dataset: Dataset | None = None,
    telemetry: dict | None = None,
) -> dict:
    legacy = job.execution_mode == "legacy_unverified" or job.dataset_id is None
    payload = {
        "id": job.id,
        "job_id": job.job_id,
        "name": job.name,
        "job_type": job.job_type,
        "dataset_id": job.dataset_id,
        "requested_by_user_id": job.requested_by_user_id,
        "status": "legacy_unverified" if legacy else str(job.status or "unknown").lower(),
        "legacy_status": job.status if legacy else None,
        "requested_mode": job.requested_mode,
        "execution_mode": "legacy_unverified" if legacy else job.execution_mode,
        "backend_label": "Legacy unverified record" if legacy else job.backend_label,
        "input_path": job.input_path,
        "output_path": job.output_path,
        "input_record_count": int(job.input_record_count or 0),
        "output_record_count": int(job.output_record_count or 0),
        "malformed_record_count": int(job.malformed_record_count or 0),
        "attempt_number": int(job.attempt_number or 1),
        "retry_of_job_id": job.retry_of_job_id,
        "verified_execution": bool(job.verified_execution) and not legacy,
        "return_code": job.return_code,
        "queued_at": _iso(job.queued_at),
        "started_at": _iso(job.started_at),
        "completed_at": _iso(job.completed_at),
        "updated_at": _iso(job.updated_at),
        "duration_seconds": _duration_seconds(job),
        "output_preview": _safe_json(job.output_preview_json, []),
        "result_summary": _safe_json(job.result_summary_json, {}),
        "dataset": _dataset_reference(dataset),
        "monitoring": _job_monitoring(job, telemetry),
        "execution_configuration": {
            "mapper_script": "engagement_mapper.py",
            "reducer_script": "engagement_reducer.py",
            "input_format": "Validated educational CSV",
            "output_format": "JSON Lines",
            "requested_mode": job.requested_mode,
        },
        "corrective_action": (
            "Create a new verified job from an eligible validated dataset; this historical row has no verifiable dataset or execution evidence."
            if legacy
            else (
                "Review the recorded diagnostics, correct the Hadoop runtime problem, then retry this job."
                if str(job.status or "").lower() == "failed"
                else None
            )
        ),
    }
    if include_logs:
        settings = MapReduceSettings.from_config()
        payload.update(
            {
                "stdout_log": _safe_log(job.stdout_log, settings),
                "stderr_log": _safe_log(job.stderr_log or job.error_log, settings),
                "error": _safe_log(job.error_log, settings) or None,
            }
        )
    return payload


def _resolve_local_executable(value: str) -> str | None:
    if not value:
        return None
    candidate = Path(value).expanduser()
    if candidate.is_file():
        return str(candidate.resolve())
    return shutil.which(value)


def _resolve_project_path(value: str) -> Path:
    candidate = Path(value).expanduser()
    if not candidate.is_absolute():
        candidate = Path(__file__).resolve().parents[1] / candidate
    return candidate.resolve()


def _hadoop_environment(settings: MapReduceSettings) -> dict:
    environment = os.environ.copy()
    if settings.hadoop_conf_dir:
        environment["HADOOP_CONF_DIR"] = str(
            _resolve_project_path(settings.hadoop_conf_dir)
        )
    return environment


def _prepare_subprocess_command(command: list[str]) -> list[str]:
    resolved = _resolve_local_executable(command[0])
    if not resolved:
        raise MapReduceServiceError(
            "HADOOP_STREAMING_START_FAILED", "The configured Hadoop executable could not start.", 503
        )
    argv = [resolved, *command[1:]]
    if os.name == "nt" and Path(resolved).suffix.lower() in {".cmd", ".bat"}:
        command_shell = os.environ.get("COMSPEC", "cmd.exe")
        return [command_shell, "/d", "/c", *argv]
    return argv


def _yarn_readiness(settings: MapReduceSettings) -> dict:
    if not settings.yarn_url:
        return {
            "ready": False,
            "reason": "The YARN ResourceManager URL is not configured.",
        }
    try:
        cluster = requests.get(
            f"{settings.yarn_url}/ws/v1/cluster/info",
            timeout=settings.yarn_timeout_seconds,
        )
        cluster.raise_for_status()
        info = cluster.json().get("clusterInfo", {})
        if str(info.get("state", "")).upper() != "STARTED":
            return {"ready": False, "reason": "The YARN ResourceManager is not started."}
        nodes_response = requests.get(
            f"{settings.yarn_url}/ws/v1/cluster/nodes",
            timeout=settings.yarn_timeout_seconds,
        )
        nodes_response.raise_for_status()
        nodes = nodes_response.json().get("nodes", {}).get("node", []) or []
        running_nodes = sum(
            1 for node in nodes if str(node.get("state", "")).upper() == "RUNNING"
        )
        if running_nodes < 1:
            return {"ready": False, "reason": "YARN has no running NodeManager."}
        metrics_response = requests.get(
            f"{settings.yarn_url}/ws/v1/cluster/metrics",
            timeout=settings.yarn_timeout_seconds,
        )
        metrics_response.raise_for_status()
        metrics = metrics_response.json().get("clusterMetrics", {})
        return {
            "ready": True,
            "yarn_ready": True,
            "reason": None,
            "resource_manager_state": "STARTED",
            "running_nodes": running_nodes,
            "hadoop_version": info.get("hadoopVersion"),
            "cluster_metrics": {
                "active_nodes": int(metrics.get("activeNodes", running_nodes) or 0),
                "total_nodes": int(metrics.get("totalNodes", running_nodes) or 0),
                "total_virtual_cores": int(metrics.get("totalVirtualCores", 0) or 0),
                "allocated_virtual_cores": int(metrics.get("allocatedVirtualCores", 0) or 0),
                "available_virtual_cores": int(metrics.get("availableVirtualCores", 0) or 0),
                "apps_running": int(metrics.get("appsRunning", 0) or 0),
                "apps_pending": int(metrics.get("appsPending", 0) or 0),
                "allocated_memory_mb": int(metrics.get("allocatedMB", 0) or 0),
                "available_memory_mb": int(metrics.get("availableMB", 0) or 0),
            },
        }
    except (requests.RequestException, ValueError, TypeError):
        return {
            "ready": False,
            "reason": "The configured YARN ResourceManager is unavailable.",
        }


def hadoop_readiness(settings: MapReduceSettings | None = None, storage=None) -> dict:
    settings = settings or MapReduceSettings.from_config()
    storage = storage or get_storage()
    try:
        settings.validate_common(storage)
    except (MapReduceServiceError, StorageError) as error:
        return {
            "ready": False,
            "reason": getattr(error, "message", "MapReduce configuration is invalid."),
        }
    if not settings.hadoop_enabled:
        return {"ready": False, "reason": "Real Hadoop Streaming is disabled."}
    resolved_executable = _resolve_local_executable(settings.hadoop_executable)
    if not resolved_executable:
        return {"ready": False, "reason": "The configured Hadoop executable was not found."}
    if not settings.streaming_jar or not Path(settings.streaming_jar).expanduser().is_file():
        return {"ready": False, "reason": "The configured Hadoop Streaming JAR was not found."}
    health = storage.health_check(force=True)
    if health.get("selected_backend") != "hdfs" or health.get("status") != "connected":
        return {
            "ready": False,
            "reason": "A connected genuine HDFS backend is required for Hadoop Streaming.",
        }
    yarn = _yarn_readiness(settings)
    if not yarn["ready"]:
        return yarn
    if os.name == "nt" and not Path(resolved_executable).with_name("winutils.exe").is_file():
        return {
            **yarn,
            "ready": False,
            "yarn_ready": True,
            "reason": (
                "The Windows Hadoop client requires winutils.exe in HADOOP_HOME/bin."
            ),
        }
    return yarn


def mapreduce_status() -> dict:
    settings = MapReduceSettings.from_config()
    storage = get_storage()
    readiness = hadoop_readiness(settings, storage)
    storage_health = storage.health_check()
    if readiness["ready"]:
        effective_mode = "hadoop"
        display_name = "Hadoop Streaming"
    elif settings.local_simulation_enabled and storage_health.get("status") in {
        "local_demo",
        "connected",
    }:
        effective_mode = "local_simulation"
        display_name = "Local MapReduce Simulation"
    else:
        effective_mode = "unavailable"
        display_name = "MapReduce Unavailable"
    return {
        "effective_mode": effective_mode,
        "display_name": display_name,
        "hadoop_enabled": settings.hadoop_enabled,
        "hadoop_ready": readiness["ready"],
        "hadoop_reason": readiness["reason"],
        "yarn_ready": bool(readiness.get("yarn_ready")),
        "yarn_running_nodes": readiness.get("running_nodes"),
        "hadoop_version": readiness.get("hadoop_version"),
        "cluster_metrics": readiness.get("cluster_metrics"),
        "local_simulation_enabled": settings.local_simulation_enabled,
        "storage_backend": storage_health.get("selected_backend"),
        "storage_status": storage_health.get("status"),
        "job_type": JOB_TYPE,
        "cancel_supported": False,
        "permissions": {
            "administrator": ["view", "create", "inspect", "retry", "read_output"],
            "analyst": ["view", "create", "inspect", "retry", "read_output"],
            "teacher": [],
            "student": [],
        },
        "job_configuration": {
            "mapper_script": "engagement_mapper.py",
            "reducer_script": "engagement_reducer.py",
            "input_format": "Validated educational CSV",
            "output_format": "Deterministic JSON Lines",
            "output_base_path": settings.output_base_path,
            "execution_policy": (
                "Genuine Hadoop Streaming only"
                if not settings.local_simulation_enabled
                else "Configured backend selection"
            ),
        },
    }


def _active_yarn_telemetry(
    settings: MapReduceSettings, job_ids: set[str]
) -> dict[str, dict]:
    if not job_ids or not settings.yarn_url:
        return {}
    try:
        response = requests.get(
            f"{settings.yarn_url}/ws/v1/cluster/apps",
            params={"states": "NEW,NEW_SAVING,SUBMITTED,ACCEPTED,RUNNING"},
            timeout=settings.yarn_timeout_seconds,
        )
        response.raise_for_status()
        applications = response.json().get("apps", {}).get("app", []) or []
    except (requests.RequestException, ValueError, TypeError):
        return {}
    result = {}
    for application in applications:
        name = str(application.get("name") or "")
        if name not in job_ids:
            continue
        progress = application.get("progress")
        try:
            progress = round(float(progress), 2)
        except (TypeError, ValueError):
            progress = None
        result[name] = {
            "application_id": application.get("id"),
            "progress_percent": progress,
            "yarn_state": application.get("state"),
            "final_status": application.get("finalStatus"),
            "queue": application.get("queue"),
            "allocated_vcores": application.get("allocatedVCores"),
            "allocated_memory_mb": application.get("allocatedMB"),
            "elapsed_time_ms": application.get("elapsedTime"),
        }
    return result


def build_hadoop_command(
    *,
    settings: MapReduceSettings,
    job_id: str,
    input_path: str,
    output_path: str,
    mapper_path: Path | None = None,
    reducer_path: Path | None = None,
) -> list[str]:
    if not re.fullmatch(r"mr-[A-Za-z0-9-]+", job_id):
        raise MapReduceServiceError("INVALID_JOB_ID", "The MapReduce job ID is invalid.")
    if not REMOTE_COMMAND_TOKEN.fullmatch(settings.streaming_python):
        raise MapReduceServiceError(
            "UNSAFE_HADOOP_ARGUMENT",
            "The Hadoop Streaming Python command contains unsafe characters.",
        )
    if not all(REMOTE_COMMAND_TOKEN.fullmatch(path) for path in (input_path, output_path)):
        raise MapReduceServiceError(
            "UNSAFE_HADOOP_ARGUMENT", "A Hadoop path contains unsafe characters."
        )

    package_dir = Path(__file__).resolve().parent
    mapper = (mapper_path or package_dir / "engagement_mapper.py").resolve()
    reducer = (reducer_path or package_dir / "engagement_reducer.py").resolve()
    if not mapper.is_file() or not reducer.is_file():
        raise MapReduceServiceError(
            "MAPREDUCE_SCRIPT_NOT_FOUND", "A Hadoop Streaming script is missing.", 500
        )

    python_token = shlex.quote(settings.streaming_python)
    return [
        settings.hadoop_executable,
        "jar",
        settings.streaming_jar,
        "-D",
        f"mapreduce.job.name={job_id}",
        "-files",
        mapper.as_uri(),
        "-files",
        reducer.as_uri(),
        "-mapper",
        f"{python_token} engagement_mapper.py",
        "-reducer",
        f"{python_token} engagement_reducer.py",
        "-input",
        input_path,
        "-output",
        output_path,
    ]


def _preview_output(raw: bytes, limit: int) -> tuple[list[dict], int, int]:
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise MapReduceServiceError(
            "INVALID_MAPREDUCE_OUTPUT", "MapReduce output is not valid UTF-8.", 500
        ) from exc
    rows = []
    count = 0
    input_count = 0
    for line in text.splitlines():
        if not line.strip():
            continue
        count += 1
        try:
            parsed = json.loads(line.split("\t", 1)[-1])
        except json.JSONDecodeError as exc:
            raise MapReduceServiceError(
                "INVALID_MAPREDUCE_OUTPUT",
                "MapReduce produced an invalid output record.",
                500,
            ) from exc
        input_count += int(parsed.get("record_count", 0) or 0)
        if len(rows) < limit:
            rows.append(parsed)
    return rows, count, input_count


def _read_output_parts(storage, output_path: str) -> tuple[bytes, list[dict]]:
    entries = storage.list_directory(output_path)
    parts = sorted(
        (
            entry
            for entry in entries
            if entry.get("type") == "file" and entry.get("name", "").startswith("part-")
        ),
        key=lambda entry: entry["name"],
    )
    if not parts:
        raise MapReduceServiceError(
            "MAPREDUCE_OUTPUT_MISSING",
            "The MapReduce job completed without a readable part file.",
            500,
        )
    buffers = [storage.read_bytes(part["path"]) for part in parts]
    return b"".join(
        value if value.endswith(b"\n") else value + b"\n" for value in buffers
    ), parts


def _execute_local(job: MapReduceJob, dataset: Dataset, storage, settings):
    try:
        source_text = storage.read_bytes(dataset.validated_storage_path).decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise MapReduceServiceError(
            "UNSUPPORTED_INPUT_ENCODING",
            "The validated dataset is not UTF-8 encoded.",
            422,
        ) from exc

    mapper_output = io.StringIO()
    mapper_errors = io.StringIO()
    mapper_stats = run_mapper_stream(io.StringIO(source_text), mapper_output, mapper_errors)
    intermediate = sorted(mapper_output.getvalue().splitlines())
    reducer_output = io.StringIO()
    reducer_errors = io.StringIO()
    reducer_stats = run_reducer_stream(
        io.StringIO("\n".join(intermediate) + ("\n" if intermediate else "")),
        reducer_output,
        reducer_errors,
    )
    output_bytes = reducer_output.getvalue().encode("utf-8")
    if not output_bytes:
        raise MapReduceServiceError(
            "NO_VALID_MAPREDUCE_RECORDS",
            "The mapper did not produce any valid records.",
            422,
        )

    storage.make_directory(job.output_path)
    output_file = storage.paths.join(job.output_path, "part-00000.jsonl")
    upload = storage.upload_bytes(output_bytes, output_file)
    verification = storage.verify_checksum(output_file, upload["checksum"])
    if verification.get("integrity_status") != "verified":
        raise MapReduceServiceError(
            "MAPREDUCE_OUTPUT_INTEGRITY_FAILED",
            "The Local Simulation output checksum did not verify.",
            500,
        )
    preview, output_count, _aggregated_input_count = _preview_output(
        output_bytes, settings.preview_rows
    )
    diagnostics = mapper_errors.getvalue() + reducer_errors.getvalue()
    return {
        "return_code": 0,
        "stdout": (
            "Local MapReduce Simulation executed the standalone mapper and reducer. "
            "No Hadoop or distributed execution was used."
        ),
        "stderr": diagnostics,
        "preview": preview,
        "input_count": mapper_stats["emitted"] + mapper_stats["rejected"],
        "output_count": output_count,
        "malformed_count": mapper_stats["rejected"] + reducer_stats["rejected"],
        "summary": {
            "mode": "local_simulation",
            "display_name": "Local MapReduce Simulation",
            "mapper_emitted": mapper_stats["emitted"],
            "mapper_rejected": mapper_stats["rejected"],
            "reducer_emitted": reducer_stats["emitted"],
            "reducer_rejected": reducer_stats["rejected"],
            "output_files": [output_file],
            "output_checksum": upload["checksum"],
            "output_size_bytes": len(output_bytes),
            "integrity_status": "verified",
            "distributed": False,
        },
    }


def _execute_hadoop(job: MapReduceJob, dataset: Dataset, storage, settings):
    readiness = hadoop_readiness(settings, storage)
    if not readiness["ready"]:
        raise MapReduceServiceError(
            "HADOOP_STREAMING_UNAVAILABLE", readiness["reason"], 503
        )
    command = build_hadoop_command(
        settings=settings,
        job_id=job.job_id,
        input_path=dataset.validated_storage_path,
        output_path=job.output_path,
    )
    job.command_json = json.dumps(command)
    process_command = _prepare_subprocess_command(command)
    try:
        result = subprocess.run(
            process_command,
            shell=False,
            capture_output=True,
            env=_hadoop_environment(settings),
            text=True,
            timeout=settings.timeout_seconds,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise MapReduceServiceError(
            "HADOOP_STREAMING_TIMEOUT",
            "The Hadoop Streaming job exceeded the configured timeout.",
            504,
        ) from exc
    except OSError as exc:
        raise MapReduceServiceError(
            "HADOOP_STREAMING_START_FAILED",
            "The configured Hadoop executable could not start.",
            503,
        ) from exc
    if result.returncode != 0:
        error = _safe_log(result.stderr, settings) or "Hadoop Streaming returned a failure code."
        raise MapReduceServiceError("HADOOP_STREAMING_FAILED", error, 500)

    output_bytes, parts = _read_output_parts(storage, job.output_path)
    preview, output_count, input_count = _preview_output(
        output_bytes, settings.preview_rows
    )
    return {
        "return_code": result.returncode,
        "stdout": result.stdout,
        "stderr": result.stderr,
        "preview": preview,
        "input_count": input_count,
        "output_count": output_count,
        "malformed_count": 0,
        "summary": {
            "mode": "hadoop",
            "display_name": "Hadoop Streaming",
            "output_files": [part["path"] for part in parts],
            "output_size_bytes": len(output_bytes),
            "distributed": True,
            "real_hadoop_completed": True,
        },
    }


def _select_execution_mode(requested_mode: str, settings, storage) -> tuple[str, str]:
    if requested_mode not in VALID_REQUESTED_MODES:
        raise MapReduceServiceError(
            "INVALID_MAPREDUCE_MODE",
            "Mode must be auto, hadoop, or local_simulation.",
            400,
        )
    readiness = hadoop_readiness(settings, storage)
    if requested_mode == "hadoop":
        if not readiness["ready"]:
            raise MapReduceServiceError(
                "HADOOP_STREAMING_UNAVAILABLE", readiness["reason"], 503
            )
        return "hadoop", "Hadoop Streaming"
    if requested_mode == "local_simulation":
        if not settings.local_simulation_enabled:
            raise MapReduceServiceError(
                "LOCAL_MAPREDUCE_DISABLED",
                "Local MapReduce Simulation is disabled.",
                503,
            )
        return "local_simulation", "Local MapReduce Simulation"
    if readiness["ready"]:
        return "hadoop", "Hadoop Streaming"
    if settings.local_simulation_enabled:
        return "local_simulation", "Local MapReduce Simulation"
    raise MapReduceServiceError(
        "MAPREDUCE_UNAVAILABLE",
        "Neither Hadoop Streaming nor Local MapReduce Simulation is available.",
        503,
    )


def _load_dataset(session, dataset_id: int) -> Dataset:
    dataset = session.get(Dataset, dataset_id)
    if dataset is None:
        raise MapReduceServiceError("DATASET_NOT_FOUND", "Dataset not found.", 404)
    if dataset.status != "completed":
        raise MapReduceServiceError(
            "DATASET_NOT_READY", "Only completed ingestions can run MapReduce.", 409
        )
    if not dataset.validated_storage_path:
        raise MapReduceServiceError(
            "VALIDATED_ARTIFACT_UNAVAILABLE",
            "The dataset has no validated storage artifact.",
            409,
        )
    return dataset


def create_job(
    *,
    dataset_id: int,
    requested_by_user_id: int,
    requested_mode: str = "auto",
    retry_of_job_id: str | None = None,
    attempt_number: int = 1,
) -> dict:
    storage = get_storage()
    settings = MapReduceSettings.from_config()
    settings.validate_common(storage)
    execution_mode, label = _select_execution_mode(requested_mode, settings, storage)
    health = storage.health_check()
    if health.get("status") not in {"connected", "local_demo"}:
        raise MapReduceServiceError(
            "STORAGE_UNAVAILABLE",
            "The selected storage backend cannot read the validated dataset.",
            503,
        )

    job_key = f"mr-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}-{uuid.uuid4().hex[:12]}"
    with session_scope() as session:
        dataset = _load_dataset(session, int(dataset_id))
        if not storage.exists(dataset.validated_storage_path):
            raise MapReduceServiceError(
                "VALIDATED_ARTIFACT_NOT_FOUND",
                "The validated dataset artifact was not found in selected storage.",
                404,
            )
        output_path = storage.paths.join(settings.output_base_path, job_key)
        now = _utcnow()
        job = MapReduceJob(
            job_id=job_key,
            name="Student engagement and academic-risk aggregation",
            status="queued",
            dataset_id=dataset.id,
            requested_by_user_id=requested_by_user_id,
            job_type=JOB_TYPE,
            requested_mode=requested_mode,
            execution_mode=execution_mode,
            backend_label=label,
            input_path=dataset.validated_storage_path,
            output_path=output_path,
            queued_at=now,
            updated_at=now,
            attempt_number=attempt_number,
            retry_of_job_id=retry_of_job_id,
            verified_execution=False,
        )
        session.add(job)
        session.flush()
        _audit_job_event(
            session, job, dataset, "MapReduce Job Queued", "queued",
            metadata={"attempt_number": attempt_number, "requested_mode": requested_mode},
        )

    return execute_job(job_key)


def execute_job(job_id: str) -> dict:
    settings = MapReduceSettings.from_config()
    storage = get_storage()
    started = time.perf_counter()
    with session_scope() as session:
        job = session.execute(
            select(MapReduceJob).where(MapReduceJob.job_id == job_id)
        ).scalar_one_or_none()
        if job is None:
            raise MapReduceServiceError("MAPREDUCE_JOB_NOT_FOUND", "Job not found.", 404)
        if str(job.status).lower() != "queued":
            raise MapReduceServiceError(
                "INVALID_MAPREDUCE_JOB_STATE", "Only queued jobs can start.", 409
            )
        dataset = _load_dataset(session, job.dataset_id)
        job.status = "running"
        job.started_at = _utcnow()
        job.updated_at = job.started_at
        _audit_job_event(session, job, dataset, "MapReduce Job Started", "running")

    try:
        with session_scope() as session:
            running = session.execute(
                select(MapReduceJob).where(MapReduceJob.job_id == job_id)
            ).scalar_one()
            dataset = _load_dataset(session, running.dataset_id)
            if running.execution_mode == "hadoop":
                result = _execute_hadoop(running, dataset, storage, settings)
            elif running.execution_mode == "local_simulation":
                result = _execute_local(running, dataset, storage, settings)
            else:
                raise MapReduceServiceError(
                    "INVALID_MAPREDUCE_MODE", "The job execution mode is invalid.", 500
                )
            completed_at = _utcnow()
            running.status = "completed"
            running.return_code = result["return_code"]
            running.stdout_log = _safe_log(result["stdout"], settings)
            running.stderr_log = _safe_log(result["stderr"], settings)
            running.error_log = None
            running.output_preview_json = json.dumps(result["preview"], sort_keys=True)
            running.result_summary_json = json.dumps(result["summary"], sort_keys=True)
            running.input_record_count = result["input_count"]
            running.output_record_count = result["output_count"]
            running.malformed_record_count = result["malformed_count"]
            running.completed_at = completed_at
            running.updated_at = completed_at
            running.duration = f"{time.perf_counter() - started:.3f}s"
            running.verified_execution = True
            _audit_job_event(
                session, running, dataset, "MapReduce Job Completed", "completed",
                metadata={
                    "input_record_count": result["input_count"],
                    "output_record_count": result["output_count"],
                    "malformed_record_count": result["malformed_count"],
                    "return_code": result["return_code"],
                },
            )
    except Exception as exc:
        if isinstance(exc, MapReduceServiceError):
            safe_error = exc.message
            return_code = 1
        elif isinstance(exc, StorageError):
            safe_error = exc.message
            return_code = 1
        else:
            safe_error = "The MapReduce job failed unexpectedly."
            return_code = 1
        try:
            if storage.exists(job.output_path):
                storage.delete_path(job.output_path, recursive=True)
        except StorageError:
            pass
        with session_scope() as session:
            failed = session.execute(
                select(MapReduceJob).where(MapReduceJob.job_id == job_id)
            ).scalar_one()
            failed.status = "failed"
            failed.return_code = return_code
            failed.error_log = _safe_log(safe_error, settings)
            failed.stderr_log = _safe_log(safe_error, settings)
            failed.completed_at = _utcnow()
            failed.updated_at = failed.completed_at
            failed.duration = f"{time.perf_counter() - started:.3f}s"
            failed.verified_execution = False
            failed_dataset = _load_dataset(session, failed.dataset_id)
            _audit_job_event(
                session, failed, failed_dataset, "MapReduce Job Failed", "failed", "high",
                metadata={"return_code": return_code, "safe_error": safe_error},
            )

    return get_job(job_id)


def list_jobs() -> list[dict]:
    with session_scope() as session:
        jobs = session.execute(
            select(MapReduceJob).order_by(MapReduceJob.id.desc())
        ).scalars().all()
        dataset_ids = {job.dataset_id for job in jobs if job.dataset_id is not None}
        datasets = (
            session.execute(select(Dataset).where(Dataset.id.in_(dataset_ids)))
            .scalars()
            .all()
            if dataset_ids
            else []
        )
        dataset_by_id = {dataset.id: dataset for dataset in datasets}
        active_ids = {
            job.job_id
            for job in jobs
            if str(job.status or "").lower() in ACTIVE_STATUSES
        }
        telemetry = _active_yarn_telemetry(MapReduceSettings.from_config(), active_ids)
        return [
            serialize_job(
                job,
                include_logs=False,
                dataset=dataset_by_id.get(job.dataset_id),
                telemetry=telemetry.get(job.job_id),
            )
            for job in jobs
        ]


def get_job(job_id: str) -> dict:
    with session_scope() as session:
        job = session.execute(
            select(MapReduceJob).where(MapReduceJob.job_id == job_id)
        ).scalar_one_or_none()
        if job is None:
            raise MapReduceServiceError("MAPREDUCE_JOB_NOT_FOUND", "Job not found.", 404)
        dataset = (
            session.get(Dataset, job.dataset_id) if job.dataset_id is not None else None
        )
        active_ids = (
            {job.job_id} if str(job.status or "").lower() in ACTIVE_STATUSES else set()
        )
        telemetry = _active_yarn_telemetry(MapReduceSettings.from_config(), active_ids)
        return serialize_job(
            job, dataset=dataset, telemetry=telemetry.get(job.job_id)
        )


def get_job_output(job_id: str) -> dict:
    job = get_job(job_id)
    if job["status"] != "completed" or not job["verified_execution"]:
        raise MapReduceServiceError(
            "MAPREDUCE_OUTPUT_NOT_AVAILABLE",
            "Output is available only for a verified completed job.",
            409,
        )
    storage = get_storage()
    try:
        raw, parts = _read_output_parts(storage, job["output_path"])
    except StorageError as exc:
        raise MapReduceServiceError(exc.code, exc.message, exc.status) from exc
    preview, count, _input_count = _preview_output(
        raw, Config.MAPREDUCE_OUTPUT_PREVIEW_ROWS
    )
    return {
        "job_id": job_id,
        "execution_mode": job["execution_mode"],
        "backend_label": job["backend_label"],
        "output_path": job["output_path"],
        "files": parts,
        "record_count": count,
        "preview": preview,
    }


def retry_job(job_id: str, requested_by_user_id: int) -> dict:
    with session_scope() as session:
        original = session.execute(
            select(MapReduceJob).where(MapReduceJob.job_id == job_id)
        ).scalar_one_or_none()
        if original is None:
            raise MapReduceServiceError("MAPREDUCE_JOB_NOT_FOUND", "Job not found.", 404)
        if original.execution_mode == "legacy_unverified" or original.dataset_id is None:
            raise MapReduceServiceError(
                "LEGACY_JOB_NOT_RETRYABLE",
                "Legacy unverified job records cannot be retried.",
                409,
            )
        if str(original.status).lower() in ACTIVE_STATUSES:
            raise MapReduceServiceError(
                "MAPREDUCE_JOB_ACTIVE", "An active job cannot be retried.", 409
            )
        dataset_id = original.dataset_id
        requested_mode = original.requested_mode
        attempt = int(original.attempt_number or 1) + 1
    return create_job(
        dataset_id=dataset_id,
        requested_by_user_id=requested_by_user_id,
        requested_mode=requested_mode,
        retry_of_job_id=job_id,
        attempt_number=attempt,
    )


def eligible_datasets() -> list[dict]:
    with session_scope() as session:
        datasets = session.execute(
            select(Dataset)
            .where(Dataset.status == "completed")
            .order_by(Dataset.id.desc())
        ).scalars().all()
        return [
            {
                "id": dataset.id,
                "name": dataset.original_filename or dataset.name,
                "valid_rows": int(dataset.valid_rows or 0),
                "storage_backend": dataset.storage_backend,
                "storage_status": dataset.storage_status,
                "validated_storage_path": dataset.validated_storage_path,
                "eligible": bool(dataset.validated_storage_path),
                "source_type": dataset.source_type,
                "version": dataset.version,
                "total_rows": int(dataset.total_rows or 0),
                "invalid_rows": int(dataset.invalid_rows or 0),
                "duplicate_rows": int(dataset.duplicate_rows or 0),
                "integrity_status": dataset.integrity_status,
                "validated_at": _iso(dataset.validated_at),
            }
            for dataset in datasets
        ]
