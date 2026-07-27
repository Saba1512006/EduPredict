from __future__ import annotations

import hashlib
import os
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path

from storage.core import (
    PROJECT_DIRECTORIES,
    StorageAdapter,
    StorageConflictError,
    StorageNotFoundError,
    StoragePathError,
    utc_iso,
)


class LocalDemoStorageAdapter(StorageAdapter):
    selected_backend = "local_demo"
    display_name = "Local Demo Storage"

    def __init__(self, settings):
        super().__init__(settings)
        self.root = Path(settings.local_demo_path).expanduser().resolve()
        anchor = Path(self.root.anchor).resolve() if self.root.anchor else None
        if anchor and self.root == anchor:
            raise StoragePathError("Local Demo Storage cannot use a drive root.")

    def _physical(self, logical_path: str | None) -> Path:
        relative = self.paths.relative(logical_path)
        candidate = (self.root / relative).resolve()
        try:
            candidate.relative_to(self.root)
        except ValueError as error:
            raise StoragePathError("The logical path escapes Local Demo Storage.") from error
        return candidate

    def _logical_from_physical(self, physical: Path) -> str:
        relative = physical.resolve().relative_to(self.root)
        if not relative.parts:
            return self.paths.base_path
        return self.paths.join(*relative.parts)

    @staticmethod
    def _modified_at(path: Path) -> str:
        return datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).isoformat()

    def _entry(self, path: Path, include_checksum: bool = False) -> dict:
        is_directory = path.is_dir()
        result = {
            "name": path.name or self.paths.base_path.rsplit("/", 1)[-1],
            "path": self._logical_from_physical(path),
            "type": "directory" if is_directory else "file",
            "size_bytes": None if is_directory else path.stat().st_size,
            "modified_at": self._modified_at(path),
            "checksum": None,
            "integrity_status": "unverified" if not is_directory else None,
        }
        if include_checksum and not is_directory:
            result["checksum"] = hashlib.sha256(path.read_bytes()).hexdigest()
            result["integrity_status"] = "verified"
        return result

    def _perform_health_check(self) -> dict:
        initialized = self.root.is_dir()
        directories_ready = initialized and all(
            (self.root / directory).is_dir() for directory in PROJECT_DIRECTORIES
        )
        return {
            "status": "local_demo",
            "initialized": initialized,
            "project_directories_ready": directories_ready,
            "error": None,
        }

    def ensure_project_directories(self) -> dict:
        self.root.mkdir(parents=True, exist_ok=True)
        created = []
        for directory in PROJECT_DIRECTORIES:
            physical = self.root / directory
            physical.mkdir(parents=True, exist_ok=True)
            if not physical.is_dir():
                raise StorageConflictError("A project storage directory could not be created.")
            created.append(self.paths.join(directory))
        self.invalidate_health_cache()
        return {"created": created, "project_directories_ready": True}

    def list_directory(self, path: str = "/") -> list:
        normalized = self.paths.normalize(path)
        physical = self._physical(normalized)
        if not physical.exists():
            raise StorageNotFoundError()
        if not physical.is_dir():
            raise StorageConflictError("The requested path is not a directory.")
        return [
            self._entry(child)
            for child in sorted(physical.iterdir(), key=lambda item: (item.is_file(), item.name.lower()))
            if not child.name.startswith(".storage-tmp-")
        ]

    def make_directory(self, path: str) -> dict:
        normalized = self.paths.assert_mutable(path, "recreated")
        physical = self._physical(normalized)
        if physical.exists() and not physical.is_dir():
            raise StorageConflictError("A file already exists at the requested path.")
        physical.mkdir(parents=True, exist_ok=True)
        self.invalidate_health_cache()
        return self._entry(physical)

    def upload_bytes(self, data: bytes, destination_path: str) -> dict:
        normalized = self.paths.assert_mutable(destination_path, "overwritten as a file")
        if not isinstance(data, (bytes, bytearray)):
            raise StorageConflictError("Storage uploads must contain bytes.")
        physical = self._physical(normalized)
        if physical.exists() and physical.is_dir():
            raise StorageConflictError("A directory already exists at the destination path.")
        physical.parent.mkdir(parents=True, exist_ok=True)
        temporary = physical.parent / f".storage-tmp-{uuid.uuid4().hex}"
        try:
            with temporary.open("xb") as handle:
                handle.write(bytes(data))
                handle.flush()
                os.fsync(handle.fileno())
            if temporary.stat().st_size != len(data):
                raise StorageConflictError("The temporary upload size did not verify.")
            os.replace(temporary, physical)
        finally:
            if temporary.exists():
                temporary.unlink(missing_ok=True)
        result = self._entry(physical, include_checksum=True)
        result["temporary_upload_used"] = True
        return result

    def read_bytes(self, path: str) -> bytes:
        physical = self._physical(self.paths.normalize(path))
        if not physical.exists():
            raise StorageNotFoundError()
        if not physical.is_file():
            raise StorageConflictError("The requested path is not a file.")
        return physical.read_bytes()

    def download_file(self, source_path: str, local_path):
        source = self._physical(self.paths.normalize(source_path))
        if not source.is_file():
            raise StorageNotFoundError()
        destination = Path(local_path)
        if destination.exists() and destination.is_dir():
            raise StorageConflictError("The local download destination is a directory.")
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, destination)
        return destination

    def get_file_status(self, path: str) -> dict:
        physical = self._physical(self.paths.normalize(path))
        if not physical.exists():
            raise StorageNotFoundError()
        return self._entry(physical, include_checksum=physical.is_file())

    def exists(self, path: str) -> bool:
        return self._physical(self.paths.normalize(path)).exists()

    def move_path(self, source: str, destination: str) -> dict:
        normalized_source = self.paths.assert_mutable(source, "moved")
        normalized_destination = self.paths.assert_mutable(destination, "used as a move target")
        source_path = self._physical(normalized_source)
        destination_path = self._physical(normalized_destination)
        if not source_path.exists():
            raise StorageNotFoundError()
        if destination_path.exists():
            raise StorageConflictError("The destination path already exists.")
        destination_path.parent.mkdir(parents=True, exist_ok=True)
        source_path.replace(destination_path)
        self.invalidate_health_cache()
        return self._entry(destination_path, include_checksum=destination_path.is_file())

    def delete_path(self, path: str, recursive: bool = False) -> dict:
        normalized = self.paths.assert_mutable(path, "deleted")
        physical = self._physical(normalized)
        if not physical.exists():
            raise StorageNotFoundError()
        if physical.is_dir():
            if recursive:
                shutil.rmtree(physical)
            else:
                try:
                    physical.rmdir()
                except OSError as error:
                    raise StorageConflictError(
                        "The directory is not empty; recursive deletion was not authorized."
                    ) from error
        else:
            physical.unlink()
        self.invalidate_health_cache()
        return {"path": normalized, "deleted": True, "recursive": bool(recursive)}

    def get_metrics(self, path: str = "/") -> dict:
        normalized = self.paths.normalize(path)
        physical = self._physical(normalized)
        if not physical.exists():
            raise StorageNotFoundError()

        files = [physical] if physical.is_file() else [item for item in physical.rglob("*") if item.is_file()]
        directories = [] if physical.is_file() else [item for item in physical.rglob("*") if item.is_dir()]
        usage = shutil.disk_usage(self.root if self.root.exists() else self.root.parent)
        logical_size = sum(item.stat().st_size for item in files)
        return {
            "path": normalized,
            "selected_backend": self.selected_backend,
            "display_name": self.display_name,
            "collected_at": utc_iso(),
            "partial": False,
            "capacity": {
                "total_bytes": usage.total,
                "used_bytes": usage.used,
                "available_bytes": usage.free,
                "percent_used": round((usage.used / usage.total) * 100, 4) if usage.total else None,
            },
            "content": {
                "file_count": len(files),
                "directory_count": len(directories),
                "logical_size_bytes": logical_size,
                "space_consumed_bytes": logical_size,
            },
            "cluster": None,
            "alerts": [],
        }
