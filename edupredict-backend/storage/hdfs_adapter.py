from __future__ import annotations

import hashlib
import socket
import uuid
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from posixpath import dirname
from urllib.parse import urlsplit, urlunsplit

from hdfs import InsecureClient
import requests

from storage.core import (
    PROJECT_DIRECTORIES,
    StorageAdapter,
    StorageConflictError,
    StorageError,
    StorageNotFoundError,
    StorageUnavailableError,
    utc_iso,
)


class _LocalWebHdfsRedirectSession(requests.Session):
    """Make WSL DataNode redirects reachable from a localhost Flask process.

    Hadoop may advertise an internal ``*.localdomain`` DataNode hostname that
    Windows cannot resolve.  For a loopback-configured NameNode only, an
    unresolvable WebHDFS redirect keeps its real DataNode port but uses the
    configured loopback host.  Resolvable and remote-cluster hostnames are
    never rewritten.
    """

    def __init__(self, namenode_url):
        super().__init__()
        parsed = urlsplit(namenode_url)
        self._namenode_host = parsed.hostname
        self.hooks["response"].append(self._rewrite_response_location)

    def _rewrite_url(self, url):
        parsed = urlsplit(str(url))
        if (
            self._namenode_host not in {"localhost", "127.0.0.1", "::1"}
            or not parsed.hostname
            or parsed.hostname in {"localhost", "127.0.0.1", "::1"}
            or not parsed.path.startswith("/webhdfs/")
        ):
            return url
        try:
            socket.getaddrinfo(parsed.hostname, parsed.port)
            return url
        except OSError:
            pass
        hostname = f"[{self._namenode_host}]" if ":" in self._namenode_host else self._namenode_host
        netloc = f"{hostname}:{parsed.port}" if parsed.port else hostname
        return urlunsplit((parsed.scheme, netloc, parsed.path, parsed.query, parsed.fragment))

    def _rewrite_response_location(self, response, *args, **kwargs):
        location = response.headers.get("location")
        if location:
            response.headers["location"] = self._rewrite_url(location)
        return response

    def request(self, method, url, **kwargs):
        return super().request(method, self._rewrite_url(url), **kwargs)

class HdfsStorageAdapter(StorageAdapter):
    selected_backend = "hdfs"
    display_name = "HDFS"

    def __init__(self, settings, client_factory=None):
        super().__init__(settings)
        self._client_factory = client_factory or self._default_client_factory
        self._client_instance = None

    def _default_client_factory(self):
        kwargs = {
            "timeout": self.settings.timeout_seconds,
            "session": _LocalWebHdfsRedirectSession(self.settings.hdfs_url),
        }
        if self.settings.hdfs_user:
            kwargs["user"] = self.settings.hdfs_user
        return InsecureClient(self.settings.hdfs_url, **kwargs)

    @property
    def client(self):
        if self._client_instance is None:
            try:
                self._client_instance = self._client_factory()
            except Exception as error:
                raise StorageUnavailableError(
                    "The configured WebHDFS client could not be initialized."
                ) from error
        return self._client_instance

    @staticmethod
    def _modified_at(status: dict):
        milliseconds = status.get("modificationTime")
        if milliseconds is None:
            return None
        return datetime.fromtimestamp(milliseconds / 1000, timezone.utc).isoformat()

    def _entry(self, logical_path: str, status: dict, include_checksum=False):
        normalized = self.paths.normalize(logical_path)
        is_directory = str(status.get("type", "")).upper() == "DIRECTORY"
        result = {
            "name": normalized.rsplit("/", 1)[-1],
            "path": normalized,
            "type": "directory" if is_directory else "file",
            "size_bytes": None if is_directory else int(status.get("length", 0)),
            "modified_at": self._modified_at(status),
            "checksum": None,
            "integrity_status": "unverified" if not is_directory else None,
        }
        if include_checksum and not is_directory:
            result["checksum"] = self.calculate_checksum(normalized)
            result["integrity_status"] = "verified"
        return result

    def _safe_call(self, operation, unavailable_message=None):
        try:
            return operation()
        except StorageError:
            raise
        except Exception as error:
            raise StorageUnavailableError(
                unavailable_message or "The configured WebHDFS operation failed."
            ) from error

    def _perform_health_check(self) -> dict:
        def check():
            self.client.status("/", strict=True)
            base_status = self.client.status(self.paths.base_path, strict=False)
            initialized = bool(base_status)
            ready = initialized and all(
                self.client.status(self.paths.join(directory), strict=False) is not None
                for directory in PROJECT_DIRECTORIES
            )
            return {
                "status": "connected",
                "initialized": initialized,
                "project_directories_ready": ready,
                "error": None,
            }

        return self._safe_call(
            check, "The configured WebHDFS endpoint is unavailable."
        )

    def ensure_project_directories(self) -> dict:
        def create():
            self.client.makedirs(self.paths.base_path)
            created = []
            for directory in PROJECT_DIRECTORIES:
                logical = self.paths.join(directory)
                self.client.makedirs(logical)
                if self.client.status(logical, strict=False) is None:
                    raise StorageUnavailableError(
                        "WebHDFS did not confirm a project directory creation."
                    )
                created.append(logical)
            self.invalidate_health_cache()
            return {"created": created, "project_directories_ready": True}

        return self._safe_call(create)

    def list_directory(self, path: str = "/") -> list:
        normalized = self.paths.normalize(path)

        def list_items():
            status = self.client.status(normalized, strict=False)
            if status is None:
                raise StorageNotFoundError()
            if str(status.get("type", "")).upper() != "DIRECTORY":
                raise StorageConflictError("The requested path is not a directory.")
            return [
                self._entry(f"{normalized.rstrip('/')}/{name}", item_status)
                for name, item_status in self.client.list(normalized, status=True)
                if not name.startswith(".storage-tmp-")
            ]

        return self._safe_call(list_items)

    def make_directory(self, path: str) -> dict:
        normalized = self.paths.assert_mutable(path, "recreated")

        def create():
            existing = self.client.status(normalized, strict=False)
            if existing and str(existing.get("type", "")).upper() != "DIRECTORY":
                raise StorageConflictError("A file already exists at the requested path.")
            self.client.makedirs(normalized)
            confirmed = self.client.status(normalized, strict=False)
            if confirmed is None:
                raise StorageUnavailableError("WebHDFS did not confirm directory creation.")
            self.invalidate_health_cache()
            return self._entry(normalized, confirmed)

        return self._safe_call(create)

    def upload_bytes(self, data: bytes, destination_path: str) -> dict:
        normalized = self.paths.assert_mutable(destination_path, "overwritten as a file")
        if not isinstance(data, (bytes, bytearray)):
            raise StorageConflictError("Storage uploads must contain bytes.")
        temporary = f"{dirname(normalized)}/.storage-tmp-{uuid.uuid4().hex}"

        def upload():
            self.client.makedirs(dirname(normalized))
            try:
                self.client.write(temporary, data=bytes(data), overwrite=True)
                temporary_status = self.client.status(temporary, strict=False)
                if temporary_status is None or int(temporary_status.get("length", -1)) != len(data):
                    raise StorageConflictError("The temporary HDFS upload size did not verify.")
                if self.client.status(normalized, strict=False) is not None:
                    self.client.delete(normalized, recursive=True)
                self.client.rename(temporary, normalized)
                final_status = self.client.status(normalized, strict=False)
                if final_status is None or int(final_status.get("length", -1)) != len(data):
                    raise StorageConflictError("The final HDFS upload size did not verify.")
                result = self._entry(normalized, final_status, include_checksum=True)
                result["temporary_upload_used"] = True
                return result
            finally:
                try:
                    if self.client.status(temporary, strict=False) is not None:
                        self.client.delete(temporary, recursive=True)
                except Exception:
                    pass

        return self._safe_call(upload)

    def read_bytes(self, path: str) -> bytes:
        normalized = self.paths.normalize(path)

        def read():
            status = self.client.status(normalized, strict=False)
            if status is None:
                raise StorageNotFoundError()
            if str(status.get("type", "")).upper() == "DIRECTORY":
                raise StorageConflictError("The requested path is not a file.")
            with self.client.read(normalized) as reader:
                return reader.read()

        return self._safe_call(read)

    def get_file_status(self, path: str) -> dict:
        normalized = self.paths.normalize(path)

        def status():
            current = self.client.status(normalized, strict=False)
            if current is None:
                raise StorageNotFoundError()
            return self._entry(normalized, current, include_checksum=True)

        return self._safe_call(status)

    def exists(self, path: str) -> bool:
        normalized = self.paths.normalize(path)
        return bool(
            self._safe_call(lambda: self.client.status(normalized, strict=False))
        )

    def move_path(self, source: str, destination: str) -> dict:
        normalized_source = self.paths.assert_mutable(source, "moved")
        normalized_destination = self.paths.assert_mutable(destination, "used as a move target")

        def move():
            source_status = self.client.status(normalized_source, strict=False)
            if source_status is None:
                raise StorageNotFoundError()
            if self.client.status(normalized_destination, strict=False) is not None:
                raise StorageConflictError("The destination path already exists.")
            self.client.makedirs(dirname(normalized_destination))
            self.client.rename(normalized_source, normalized_destination)
            moved_status = self.client.status(normalized_destination, strict=False)
            if moved_status is None:
                raise StorageUnavailableError("WebHDFS did not confirm the move operation.")
            self.invalidate_health_cache()
            return self._entry(
                normalized_destination,
                moved_status,
                include_checksum=str(moved_status.get("type", "")).upper() != "DIRECTORY",
            )

        return self._safe_call(move)

    def delete_path(self, path: str, recursive: bool = False) -> dict:
        normalized = self.paths.assert_mutable(path, "deleted")

        def delete():
            status = self.client.status(normalized, strict=False)
            if status is None:
                raise StorageNotFoundError()
            if (
                str(status.get("type", "")).upper() == "DIRECTORY"
                and not recursive
                and self.client.list(normalized)
            ):
                raise StorageConflictError(
                    "The directory is not empty; recursive deletion was not authorized."
                )
            deleted = self.client.delete(normalized, recursive=bool(recursive))
            if not deleted or self.client.status(normalized, strict=False) is not None:
                raise StorageUnavailableError("WebHDFS did not confirm deletion.")
            self.invalidate_health_cache()
            return {"path": normalized, "deleted": True, "recursive": bool(recursive)}

        return self._safe_call(delete)

    def _jmx_bean(self, query: str) -> dict:
        try:
            response = requests.get(
                f"{self.settings.hdfs_url.rstrip('/')}/jmx",
                params={"qry": query},
                timeout=self.settings.timeout_seconds,
            )
            response.raise_for_status()
            beans = response.json().get("beans") or []
            return beans[0] if beans else {}
        except Exception as error:
            raise StorageUnavailableError(
                "HDFS monitoring metrics are temporarily unavailable."
            ) from error

    def _configured_replication(self):
        try:
            response = requests.get(
                f"{self.settings.hdfs_url.rstrip('/')}/conf",
                timeout=self.settings.timeout_seconds,
            )
            response.raise_for_status()
            root = ET.fromstring(response.text)
            for property_node in root.findall("property"):
                if property_node.findtext("name") == "dfs.replication":
                    value = property_node.findtext("value")
                    return int(value) if value is not None else None
        except Exception:
            return None
        return None

    @staticmethod
    def _first(mapping, *names):
        for name in names:
            if name in mapping and mapping[name] is not None:
                return mapping[name]
        return None

    def get_metrics(self, path: str = "/") -> dict:
        normalized = self.paths.normalize(path)

        def collect():
            status = self.client.status(normalized, strict=False)
            if status is None:
                raise StorageNotFoundError()
            summary = self.client.content(normalized, strict=True) or {}
            alerts = []
            partial = False
            state = {}
            filesystem = {}
            info = {}
            try:
                state = self._jmx_bean("Hadoop:service=NameNode,name=FSNamesystemState")
                filesystem = self._jmx_bean("Hadoop:service=NameNode,name=FSNamesystem")
                info = self._jmx_bean("Hadoop:service=NameNode,name=NameNodeInfo")
            except StorageUnavailableError as error:
                partial = True
                alerts.append({
                    "severity": "warning",
                    "code": "JMX_UNAVAILABLE",
                    "message": error.message,
                })

            live_nodes = self._first(state, "NumLiveDataNodes")
            dead_nodes = self._first(state, "NumDeadDataNodes")
            missing_blocks = self._first(filesystem, "MissingBlocks", "MissingReplOneBlocks")
            under_replicated = self._first(filesystem, "UnderReplicatedBlocks")
            corrupt_blocks = self._first(filesystem, "CorruptBlocks")
            pending_replication = self._first(filesystem, "PendingReplicationBlocks")
            safemode = self._first(info, "Safemode")

            if isinstance(dead_nodes, (int, float)) and dead_nodes > 0:
                alerts.append({"severity": "high", "code": "DEAD_DATANODES", "message": f"{int(dead_nodes)} DataNode(s) are not responding."})
            if isinstance(missing_blocks, (int, float)) and missing_blocks > 0:
                alerts.append({"severity": "high", "code": "MISSING_BLOCKS", "message": f"{int(missing_blocks)} HDFS block(s) are missing."})
            if isinstance(corrupt_blocks, (int, float)) and corrupt_blocks > 0:
                alerts.append({"severity": "high", "code": "CORRUPT_BLOCKS", "message": f"{int(corrupt_blocks)} HDFS block(s) are corrupt."})
            if isinstance(under_replicated, (int, float)) and under_replicated > 0:
                alerts.append({"severity": "warning", "code": "UNDER_REPLICATED_BLOCKS", "message": f"{int(under_replicated)} HDFS block(s) are under-replicated."})
            if safemode and str(safemode).strip().lower() not in {"", "off", "false"}:
                alerts.append({"severity": "warning", "code": "SAFEMODE_ACTIVE", "message": "The NameNode reports SafeMode as active."})

            total = self._first(state, "CapacityTotal")
            used = self._first(state, "CapacityUsed")
            available = self._first(state, "CapacityRemaining")
            percent = None
            if isinstance(total, (int, float)) and total:
                percent = round((float(used or 0) / float(total)) * 100, 4)

            return {
                "path": normalized,
                "selected_backend": self.selected_backend,
                "display_name": self.display_name,
                "collected_at": utc_iso(),
                "partial": partial,
                "capacity": {
                    "total_bytes": total,
                    "used_bytes": used,
                    "available_bytes": available,
                    "percent_used": percent,
                },
                "content": {
                    "file_count": summary.get("fileCount"),
                    "directory_count": summary.get("directoryCount"),
                    "logical_size_bytes": summary.get("length"),
                    "space_consumed_bytes": summary.get("spaceConsumed"),
                },
                "cluster": {
                    "live_datanodes": live_nodes,
                    "dead_datanodes": dead_nodes,
                    "blocks_total": self._first(filesystem, "BlocksTotal", "BlockCapacity"),
                    "missing_blocks": missing_blocks,
                    "under_replicated_blocks": under_replicated,
                    "corrupt_blocks": corrupt_blocks,
                    "pending_replication_blocks": pending_replication,
                    "configured_replication": self._configured_replication(),
                    "safemode": safemode or "Off",
                    "cluster_id": self._first(info, "ClusterId"),
                },
                "alerts": alerts,
            }

        return self._safe_call(
            collect,
            "HDFS metrics could not be collected from the configured NameNode.",
        )
