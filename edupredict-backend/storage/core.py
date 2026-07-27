from __future__ import annotations

import hashlib
import re
import threading
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from urllib.parse import urlparse

from werkzeug.utils import secure_filename


PROJECT_DIRECTORIES = (
    "raw",
    "validated",
    "processed",
    "predictions",
    "models",
    "reports",
    "logs",
    "rejected",
)


def utc_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class StorageError(Exception):
    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


class StorageConfigurationError(StorageError):
    def __init__(self, message: str):
        super().__init__("INVALID_STORAGE_CONFIGURATION", message, 503)


class StoragePathError(StorageError):
    def __init__(self, message: str):
        super().__init__("INVALID_STORAGE_PATH", message, 400)


class StorageUnavailableError(StorageError):
    def __init__(self, message: str = "The selected storage backend is unavailable."):
        super().__init__("STORAGE_UNAVAILABLE", message, 503)


class StorageNotFoundError(StorageError):
    def __init__(self, message: str = "The requested storage path does not exist."):
        super().__init__("STORAGE_PATH_NOT_FOUND", message, 404)


class StorageConflictError(StorageError):
    def __init__(self, message: str):
        super().__init__("STORAGE_OPERATION_CONFLICT", message, 409)


@dataclass(frozen=True)
class StorageSettings:
    hdfs_enabled: bool
    hdfs_url: str
    hdfs_user: str
    base_path: str
    timeout_seconds: int
    local_demo_enabled: bool
    local_demo_path: str
    health_cache_seconds: int
    max_upload_bytes: int

    @classmethod
    def from_config(cls, config):
        return cls(
            hdfs_enabled=bool(config.HDFS_ENABLED),
            hdfs_url=str(config.HDFS_URL or "").strip(),
            hdfs_user=str(config.HDFS_USER or "").strip(),
            base_path=str(config.HDFS_BASE_PATH or "").strip(),
            timeout_seconds=int(config.HDFS_TIMEOUT_SECONDS),
            local_demo_enabled=bool(config.HDFS_LOCAL_DEMO_ENABLED),
            local_demo_path=str(config.HDFS_LOCAL_DEMO_PATH or "").strip(),
            health_cache_seconds=int(config.HDFS_HEALTH_CACHE_SECONDS),
            max_upload_bytes=int(config.MAX_STORAGE_UPLOAD_BYTES),
        )

    def validate(self):
        if self.timeout_seconds < 1:
            raise StorageConfigurationError("HDFS timeout must be at least one second.")
        if self.health_cache_seconds < 0:
            raise StorageConfigurationError("Storage health-cache duration cannot be negative.")
        if self.max_upload_bytes < 1:
            raise StorageConfigurationError("Storage upload limit must be positive.")
        LogicalPathPolicy(self.base_path)
        if self.hdfs_enabled:
            parsed = urlparse(self.hdfs_url)
            if parsed.scheme not in {"http", "https"} or not parsed.netloc:
                raise StorageConfigurationError(
                    "HDFS_URL must be an HTTP or HTTPS WebHDFS endpoint."
                )
        if self.local_demo_enabled and not self.local_demo_path:
            raise StorageConfigurationError("Local Demo Storage path cannot be empty.")
        return self


class LogicalPathPolicy:
    def __init__(self, base_path: str):
        raw = str(base_path or "").strip()
        if not raw or not raw.startswith("/"):
            raise StorageConfigurationError("HDFS_BASE_PATH must be an absolute POSIX path.")
        if "\x00" in raw or "\\" in raw or ".." in raw.split("/"):
            raise StorageConfigurationError("HDFS_BASE_PATH contains unsafe path syntax.")
        normalized = "/" + "/".join(part for part in raw.split("/") if part and part != ".")
        if normalized == "/":
            raise StorageConfigurationError("HDFS_BASE_PATH cannot be the storage root.")
        self.base_path = normalized.rstrip("/")

    def normalize(self, path: str | None) -> str:
        raw = "/" if path is None else str(path).strip()
        if "\x00" in raw:
            raise StoragePathError("Storage paths cannot contain null bytes.")
        if re.match(r"^[A-Za-z]:", raw) or raw.startswith("//") or raw.startswith("\\\\"):
            raise StoragePathError("Local or UNC filesystem paths are not valid logical paths.")
        if "\\" in raw:
            raise StoragePathError("Storage paths must use POSIX forward slashes.")
        if ".." in raw.split("/"):
            raise StoragePathError("Parent-directory traversal is not allowed.")

        if raw in {"", "/", "."}:
            return self.base_path
        if raw.startswith("/"):
            candidate = "/" + "/".join(
                part for part in raw.split("/") if part and part != "."
            )
            if candidate != self.base_path and not candidate.startswith(self.base_path + "/"):
                raise StoragePathError(
                    f"Storage paths must remain under {self.base_path}."
                )
            return candidate.rstrip("/") or self.base_path

        relative = "/".join(part for part in raw.split("/") if part and part != ".")
        if not relative:
            return self.base_path
        return f"{self.base_path}/{relative}"

    def relative(self, path: str | None) -> str:
        normalized = self.normalize(path)
        return normalized[len(self.base_path):].lstrip("/")

    def join(self, *parts: str) -> str:
        values = [str(part) for part in parts if str(part).strip("/")]
        if not values:
            return self.base_path
        if values[0].strip().startswith("/"):
            current = self.normalize(values[0])
            values = values[1:]
        else:
            current = self.base_path
        for value in values:
            current = self.normalize(f"{current.rstrip('/')}/{value.strip('/')}")
        return current

    def assert_mutable(self, path: str | None, operation: str):
        normalized = self.normalize(path)
        if normalized == self.base_path:
            raise StoragePathError(f"The storage root cannot be {operation}.")
        return normalized

    @staticmethod
    def safe_filename(filename: str | None) -> str:
        raw = str(filename or "").strip()
        if not raw or "\x00" in raw:
            raise StoragePathError("A safe filename is required.")
        if re.match(r"^[A-Za-z]:", raw) or "/" in raw or "\\" in raw:
            raise StoragePathError("Uploaded filenames cannot contain filesystem paths.")
        safe = secure_filename(raw)
        if not safe or safe in {".", ".."}:
            raise StoragePathError("The uploaded filename is not safe.")
        return safe


class StorageAdapter(ABC):
    selected_backend = "unknown"
    display_name = "Storage"

    def __init__(self, settings: StorageSettings):
        self.settings = settings
        self.paths = LogicalPathPolicy(settings.base_path)
        self._health_lock = threading.Lock()
        self._health_cache = None
        self._health_cached_at = 0.0
        self._last_success_at = None

    def health_check(self, force: bool = False) -> dict:
        with self._health_lock:
            now = time.monotonic()
            if (
                not force
                and self._health_cache is not None
                and now - self._health_cached_at <= self.settings.health_cache_seconds
            ):
                return dict(self._health_cache)

            started = time.perf_counter()
            checked_at = utc_iso()
            try:
                result = self._perform_health_check()
            except StorageError as error:
                result = {
                    "status": "unavailable",
                    "initialized": False,
                    "project_directories_ready": False,
                    "error": error.message,
                }
            except Exception:
                result = {
                    "status": "unavailable",
                    "initialized": False,
                    "project_directories_ready": False,
                    "error": "The configured storage service did not respond.",
                }

            latency = round((time.perf_counter() - started) * 1000, 2)
            if result.get("status") in {"connected", "local_demo"}:
                self._last_success_at = checked_at
            payload = {
                "status": result.get("status", "unavailable"),
                "selected_backend": self.selected_backend,
                "display_name": self.display_name,
                "base_logical_path": self.paths.base_path,
                "initialized": bool(result.get("initialized")),
                "last_check_at": checked_at,
                "last_success_at": self._last_success_at,
                "response_latency_ms": latency,
                "project_directories_ready": bool(
                    result.get("project_directories_ready")
                ),
                "error": result.get("error"),
            }
            self._health_cache = payload
            self._health_cached_at = now
            return dict(payload)

    def invalidate_health_cache(self):
        self._health_cache = None
        self._health_cached_at = 0.0

    def project_path(self, directory: str) -> str:
        if directory not in PROJECT_DIRECTORIES:
            raise StoragePathError("The requested project directory is not approved.")
        return self.paths.join(directory)

    def upload_file(self, local_path, destination_path: str) -> dict:
        source = Path(local_path)
        if not source.is_file():
            raise StorageNotFoundError("The trusted local source file does not exist.")
        return self.upload_bytes(source.read_bytes(), destination_path)

    def download_file(self, source_path: str, local_path):
        destination = Path(local_path)
        if destination.exists() and destination.is_dir():
            raise StorageConflictError("The local download destination is a directory.")
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(self.read_bytes(source_path))
        return destination

    def read_text(self, path: str, encoding: str = "utf-8") -> str:
        try:
            return self.read_bytes(path).decode(encoding)
        except UnicodeDecodeError as error:
            raise StorageError(
                "STORAGE_TEXT_DECODING_FAILED",
                "The stored file is not valid UTF-8 text.",
                422,
            ) from error

    def write_text(self, path: str, content: str, encoding: str = "utf-8") -> dict:
        return self.upload_bytes(str(content).encode(encoding), path)

    def calculate_checksum(self, path: str) -> str:
        return hashlib.sha256(self.read_bytes(path)).hexdigest()

    def verify_checksum(self, path: str, expected_checksum: str) -> dict:
        actual = self.calculate_checksum(path)
        return {
            "path": self.paths.normalize(path),
            "expected_checksum": expected_checksum,
            "actual_checksum": actual,
            "integrity_status": "verified" if actual == expected_checksum else "mismatch",
        }

    def get_metrics(self, path: str = "/") -> dict:
        """Return adapter-derived metrics without inventing unavailable values."""
        raise StorageUnavailableError(
            "Metrics are unavailable for the selected storage backend."
        )

    @abstractmethod
    def _perform_health_check(self) -> dict:
        raise NotImplementedError

    @abstractmethod
    def ensure_project_directories(self) -> dict:
        raise NotImplementedError

    @abstractmethod
    def list_directory(self, path: str = "/") -> list:
        raise NotImplementedError

    @abstractmethod
    def make_directory(self, path: str) -> dict:
        raise NotImplementedError

    @abstractmethod
    def upload_bytes(self, data: bytes, destination_path: str) -> dict:
        raise NotImplementedError

    @abstractmethod
    def read_bytes(self, path: str) -> bytes:
        raise NotImplementedError

    @abstractmethod
    def get_file_status(self, path: str) -> dict:
        raise NotImplementedError

    @abstractmethod
    def exists(self, path: str) -> bool:
        raise NotImplementedError

    @abstractmethod
    def move_path(self, source: str, destination: str) -> dict:
        raise NotImplementedError

    @abstractmethod
    def delete_path(self, path: str, recursive: bool = False) -> dict:
        raise NotImplementedError


class DisabledStorageAdapter(StorageAdapter):
    selected_backend = "disabled"
    display_name = "Storage Disabled"

    def _perform_health_check(self) -> dict:
        return {
            "status": "disabled",
            "initialized": False,
            "project_directories_ready": False,
            "error": "External storage is disabled by configuration.",
        }

    def _disabled(self):
        raise StorageUnavailableError("External storage is disabled by configuration.")

    ensure_project_directories = lambda self: self._disabled()
    list_directory = lambda self, path="/": self._disabled()
    make_directory = lambda self, path: self._disabled()
    upload_bytes = lambda self, data, destination_path: self._disabled()
    read_bytes = lambda self, path: self._disabled()
    get_file_status = lambda self, path: self._disabled()
    exists = lambda self, path: self._disabled()
    move_path = lambda self, source, destination: self._disabled()
    delete_path = lambda self, path, recursive=False: self._disabled()
    get_metrics = lambda self, path="/": self._disabled()


class UnavailableStorageAdapter(DisabledStorageAdapter):
    selected_backend = "unavailable"
    display_name = "Storage Unavailable"

    def __init__(self, settings: StorageSettings, safe_error: str):
        super().__init__(settings)
        self.safe_error = safe_error

    def _perform_health_check(self) -> dict:
        return {
            "status": "unavailable",
            "initialized": False,
            "project_directories_ready": False,
            "error": self.safe_error,
        }

    def _disabled(self):
        raise StorageUnavailableError(self.safe_error)
