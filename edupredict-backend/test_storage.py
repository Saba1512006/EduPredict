import hashlib
import io
import json
import shutil
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock

from config import Config
import database
from main import app
from orm import dispose_engines
from storage.artifacts import persist_dataset_artifacts
from storage.core import (
    PROJECT_DIRECTORIES,
    DisabledStorageAdapter,
    LogicalPathPolicy,
    StoragePathError,
    StorageSettings,
    StorageUnavailableError,
)
from storage.factory import build_storage, initialize_storage, reset_storage_factory
from storage.hdfs_adapter import HdfsStorageAdapter, _LocalWebHdfsRedirectSession
from storage.local_demo import LocalDemoStorageAdapter


def settings(root, *, hdfs=False, local=True, url="http://localhost:9870"):
    return StorageSettings(
        hdfs_enabled=hdfs,
        hdfs_url=url,
        hdfs_user="",
        base_path="/edupredict",
        timeout_seconds=1,
        local_demo_enabled=local,
        local_demo_path=str(root),
        health_cache_seconds=0,
        max_upload_bytes=1024 * 1024,
    )


class TestStorageAdaptersAndPaths(unittest.TestCase):
    def setUp(self):
        self.temp = Path(tempfile.mkdtemp(prefix="edupredict-storage-unit-"))
        self.root = self.temp / "local-root"
        self.adapter = LocalDemoStorageAdapter(settings(self.root))

    def tearDown(self):
        shutil.rmtree(self.temp, ignore_errors=True)

    def test_factory_selects_disabled_local_demo_and_real_hdfs_without_fallback(self):
        disabled = build_storage(settings(self.root, hdfs=False, local=False))
        self.assertIsInstance(disabled, DisabledStorageAdapter)
        self.assertEqual(disabled.health_check()["status"], "disabled")

        local = build_storage(settings(self.root, hdfs=False, local=True))
        self.assertIsInstance(local, LocalDemoStorageAdapter)
        self.assertEqual(local.selected_backend, "local_demo")
        self.assertEqual(local.display_name, "Local Demo Storage")

        hdfs = build_storage(
            settings(self.root, hdfs=True, local=True),
            hdfs_client_factory=lambda: MagicMock(),
        )
        self.assertIsInstance(hdfs, HdfsStorageAdapter)
        self.assertEqual(hdfs.selected_backend, "hdfs")

    def test_hdfs_health_success_and_failure_are_not_fabricated(self):
        healthy_client = MagicMock()
        healthy_client.status.return_value = {"type": "DIRECTORY"}
        adapter = HdfsStorageAdapter(
            settings(self.root, hdfs=True, local=False),
            client_factory=lambda: healthy_client,
        )
        health = adapter.health_check(force=True)
        self.assertEqual(health["status"], "connected")
        self.assertTrue(health["project_directories_ready"])
        healthy_client.status.assert_any_call("/", strict=True)

        failed_client = MagicMock()
        failed_client.status.side_effect = ConnectionError("private socket detail")
        failed = HdfsStorageAdapter(
            settings(self.root, hdfs=True, local=False),
            client_factory=lambda: failed_client,
        ).health_check(force=True)
        self.assertEqual(failed["status"], "unavailable")
        self.assertEqual(failed["error"], "The configured WebHDFS endpoint is unavailable.")
        self.assertNotIn("private socket", failed["error"])


    def test_local_wsl_redirect_rewrite_is_scoped_and_safe(self):
        session = _LocalWebHdfsRedirectSession("http://localhost:9870")
        advertised = "http://DESKTOP.localdomain:9864/webhdfs/v1/edupredict/raw/file.csv?op=CREATE"
        with unittest.mock.patch("storage.hdfs_adapter.socket.getaddrinfo", side_effect=OSError):
            rewritten = session._rewrite_url(advertised)
        self.assertEqual(
            rewritten,
            "http://localhost:9864/webhdfs/v1/edupredict/raw/file.csv?op=CREATE",
        )
        remote = _LocalWebHdfsRedirectSession("https://namenode.example.edu:9871")
        self.assertEqual(remote._rewrite_url(advertised), advertised)
    def test_hdfs_metrics_are_backend_derived_and_alerts_are_honest(self):
        client = MagicMock()
        client.status.return_value = {"type": "DIRECTORY"}
        client.content.return_value = {
            "fileCount": 4,
            "directoryCount": 3,
            "length": 2048,
            "spaceConsumed": 2048,
        }
        adapter = HdfsStorageAdapter(
            settings(self.root, hdfs=True, local=False),
            client_factory=lambda: client,
        )
        adapter._jmx_bean = MagicMock(side_effect=[
            {"CapacityTotal": 10000, "CapacityUsed": 2500, "CapacityRemaining": 7500, "NumLiveDataNodes": 1, "NumDeadDataNodes": 0},
            {"BlocksTotal": 4, "MissingBlocks": 0, "UnderReplicatedBlocks": 0, "CorruptBlocks": 0, "PendingReplicationBlocks": 0},
            {"Safemode": "Off", "ClusterId": "test-cluster"},
        ])
        adapter._configured_replication = MagicMock(return_value=1)
        result = adapter.get_metrics("/")
        self.assertEqual(result["selected_backend"], "hdfs")
        self.assertEqual(result["capacity"]["used_bytes"], 2500)
        self.assertEqual(result["content"]["file_count"], 4)
        self.assertEqual(result["cluster"]["live_datanodes"], 1)
        self.assertEqual(result["cluster"]["configured_replication"], 1)
        self.assertEqual(result["alerts"], [])

    def test_local_metrics_use_real_isolated_filesystem_values(self):
        self.adapter.ensure_project_directories()
        self.adapter.upload_bytes(b"12345", "reports/metric.txt")
        result = self.adapter.get_metrics("reports")
        self.assertEqual(result["selected_backend"], "local_demo")
        self.assertEqual(result["content"]["file_count"], 1)
        self.assertEqual(result["content"]["logical_size_bytes"], 5)
        self.assertIsNone(result["cluster"])
    def test_project_directories_and_local_health(self):
        before = self.adapter.health_check(force=True)
        self.assertEqual(before["status"], "local_demo")
        self.assertFalse(before["initialized"])
        created = self.adapter.ensure_project_directories()
        self.assertEqual(set(created["created"]), {f"/edupredict/{name}" for name in PROJECT_DIRECTORIES})
        after = self.adapter.health_check(force=True)
        self.assertTrue(after["initialized"])
        self.assertTrue(after["project_directories_ready"])

    def test_local_upload_read_download_list_move_delete_and_checksum(self):
        self.adapter.ensure_project_directories()
        payload = b"phase-six-storage-bytes\n"
        upload = self.adapter.upload_bytes(payload, "raw/unit/source.csv")
        self.assertTrue(upload["temporary_upload_used"])
        self.assertEqual(upload["checksum"], hashlib.sha256(payload).hexdigest())
        self.assertFalse(any(path.name.startswith(".storage-tmp-") for path in self.root.rglob("*")))
        self.assertEqual(self.adapter.read_bytes(upload["path"]), payload)
        self.assertEqual(self.adapter.read_text(upload["path"]), payload.decode())
        self.assertTrue(self.adapter.exists(upload["path"]))
        self.assertIn("source.csv", {entry["name"] for entry in self.adapter.list_directory("raw/unit")})

        destination = self.temp / "downloaded.csv"
        self.adapter.download_file(upload["path"], destination)
        self.assertEqual(destination.read_bytes(), payload)
        verification = self.adapter.verify_checksum(upload["path"], upload["checksum"])
        self.assertEqual(verification["integrity_status"], "verified")
        self.assertEqual(
            self.adapter.verify_checksum(upload["path"], "0" * 64)["integrity_status"],
            "mismatch",
        )

        moved = self.adapter.move_path(upload["path"], "processed/unit/moved.csv")
        self.assertFalse(self.adapter.exists(upload["path"]))
        self.assertEqual(self.adapter.read_bytes(moved["path"]), payload)
        self.assertTrue(self.adapter.delete_path(moved["path"])["deleted"])

    def test_upload_file_and_text_helpers(self):
        self.adapter.ensure_project_directories()
        source = self.temp / "trusted.txt"
        source.write_text("trusted source", encoding="utf-8")
        uploaded = self.adapter.upload_file(source, "reports/trusted.txt")
        self.assertEqual(self.adapter.read_text(uploaded["path"]), "trusted source")
        written = self.adapter.write_text("logs/status.txt", "healthy")
        self.assertEqual(self.adapter.read_bytes(written["path"]), b"healthy")

    def test_path_security_rejects_traversal_null_local_paths_and_outside_base(self):
        policy = LogicalPathPolicy("/edupredict")
        invalid = (
            "../outside",
            "raw/../outside",
            "raw/\x00bad",
            "C:/Windows/system.ini",
            "C:\\Windows\\system.ini",
            "//server/share/file",
            "/tmp/outside",
            "/edupredictor/not-inside",
        )
        for path in invalid:
            with self.subTest(path=path):
                with self.assertRaises(StoragePathError):
                    policy.normalize(path)
        self.assertEqual(policy.normalize("raw/./safe.csv"), "/edupredict/raw/safe.csv")

    def test_root_cannot_be_moved_deleted_or_used_as_file(self):
        self.adapter.ensure_project_directories()
        for operation in (
            lambda: self.adapter.delete_path("/"),
            lambda: self.adapter.move_path("/", "raw/root"),
            lambda: self.adapter.move_path("raw", "/"),
            lambda: self.adapter.upload_bytes(b"x", "/"),
        ):
            with self.assertRaises(StoragePathError):
                operation()

    def test_local_root_must_not_be_drive_root(self):
        drive_root = Path(self.root.anchor or "/")
        with self.assertRaises(StoragePathError):
            LocalDemoStorageAdapter(settings(drive_root))


class TestStorageApiAndIngestion(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = Path(tempfile.mkdtemp(prefix="edupredict-storage-api-"))
        cls.database_path = cls.temp / "storage-api.db"
        cls.storage_root = cls.temp / "local-demo"
        cls.original_config = {
            "DATABASE_URL": Config.DATABASE_URL,
            "DATABASE_PATH": Config.DATABASE_PATH,
            "HDFS_ENABLED": Config.HDFS_ENABLED,
            "HDFS_LOCAL_DEMO_ENABLED": Config.HDFS_LOCAL_DEMO_ENABLED,
            "HDFS_LOCAL_DEMO_PATH": Config.HDFS_LOCAL_DEMO_PATH,
            "HDFS_HEALTH_CACHE_SECONDS": Config.HDFS_HEALTH_CACHE_SECONDS,
        }
        Config.DATABASE_URL = None
        Config.DATABASE_PATH = str(cls.database_path)
        Config.HDFS_ENABLED = False
        Config.HDFS_LOCAL_DEMO_ENABLED = True
        Config.HDFS_LOCAL_DEMO_PATH = str(cls.storage_root)
        Config.HDFS_HEALTH_CACHE_SECONDS = 0
        dispose_engines()
        reset_storage_factory()
        database.init_db(seed_demo=True)
        initialize_storage()
        cls.client = app.test_client()
        cls.admin_token = cls.login_once(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        cls.analyst_token = cls.login_once(Config.DEMO_ANALYST_EMAIL, Config.DEMO_ANALYST_PASSWORD)
        cls.student_token = cls.login_once(Config.DEMO_STUDENT_EMAIL, Config.DEMO_STUDENT_PASSWORD)

    @classmethod
    def tearDownClass(cls):
        dispose_engines()
        reset_storage_factory()
        for name, value in cls.original_config.items():
            setattr(Config, name, value)
        shutil.rmtree(cls.temp, ignore_errors=True)

    @classmethod
    def login_once(cls, email, password):
        response = cls.client.post("/api/auth/login", json={"email": email, "password": password})
        if response.status_code != 200:
            raise AssertionError(response.get_json())
        return response.get_json()["token"]

    @staticmethod
    def headers(token):
        return {"Authorization": f"Bearer {token}"}

    def test_status_permissions_and_no_physical_path_exposure(self):
        response = self.client.get("/api/storage/status", headers=self.headers(self.admin_token))
        self.assertEqual(response.status_code, 200, response.get_json())
        data = response.get_json()["data"]
        self.assertEqual(data["status"], "local_demo")
        self.assertEqual(data["selected_backend"], "local_demo")
        self.assertEqual(data["display_name"], "Local Demo Storage")
        self.assertEqual(data["base_logical_path"], "/edupredict")
        self.assertTrue(data["permissions"]["can_delete"])
        self.assertTrue(data["permissions"]["can_rename"])
        self.assertIn("models", data["permissions"]["approved_write_directories"])
        self.assertNotIn(str(self.storage_root), json.dumps(data))
        student = self.client.get("/api/storage/status", headers=self.headers(self.student_token))
        self.assertEqual(student.status_code, 403)

    def test_explicit_health_retry_initializes_project_directories(self):
        storage = MagicMock()
        storage.health_check.side_effect = [
            {
                "status": "connected",
                "selected_backend": "hdfs",
                "display_name": "HDFS",
                "base_logical_path": "/edupredict",
                "initialized": False,
                "project_directories_ready": False,
                "error": None,
            },
            {
                "status": "connected",
                "selected_backend": "hdfs",
                "display_name": "HDFS",
                "base_logical_path": "/edupredict",
                "initialized": True,
                "project_directories_ready": True,
                "error": None,
            },
        ]
        with unittest.mock.patch("routes.get_storage", return_value=storage):
            response = self.client.get(
                "/api/storage/status?refresh=true",
                headers=self.headers(self.admin_token),
            )
        self.assertEqual(response.status_code, 200, response.get_json())
        self.assertTrue(response.get_json()["data"]["project_directories_ready"])
        storage.ensure_project_directories.assert_called_once_with()

    def test_local_demo_api_workflow_and_backend_rbac(self):
        analyst_headers = self.headers(self.analyst_token)
        admin_headers = self.headers(self.admin_token)
        directory = self.client.post(
            "/api/storage/directories",
            json={"path": "reports/api-workflow"},
            headers=analyst_headers,
        )
        self.assertEqual(directory.status_code, 201, directory.get_json())
        upload = self.client.post(
            "/api/storage/upload",
            data={"path": "reports/api-workflow", "file": (io.BytesIO(b"api bytes"), "proof.txt")},
            content_type="multipart/form-data",
            headers=analyst_headers,
        )
        self.assertEqual(upload.status_code, 201, upload.get_json())
        source = upload.get_json()["data"]["path"]
        listing = self.client.get(
            "/api/storage/browse?path=reports/api-workflow", headers=analyst_headers
        )
        self.assertEqual(listing.status_code, 200, listing.get_json())
        self.assertEqual([item["name"] for item in listing.get_json()["data"]["entries"]], ["proof.txt"])
        metrics = self.client.get(
            "/api/storage/metrics?path=reports/api-workflow", headers=analyst_headers
        )
        self.assertEqual(metrics.status_code, 200, metrics.get_json())
        self.assertEqual(metrics.get_json()["data"]["content"]["file_count"], 1)
        self.assertNotIn(str(self.storage_root), json.dumps(metrics.get_json()))
        tree = self.client.get(
            "/api/storage/tree?path=reports&depth=2", headers=analyst_headers
        )
        self.assertEqual(tree.status_code, 200, tree.get_json())
        self.assertEqual(tree.get_json()["data"]["root"]["path"], "/edupredict/reports")
        self.assertGreaterEqual(tree.get_json()["data"]["entry_count"], 3)
        status = self.client.get(
            f"/api/storage/file-status?path={source}", headers=analyst_headers
        )
        self.assertEqual(status.status_code, 200, status.get_json())
        self.assertEqual(status.get_json()["data"]["checksum"], hashlib.sha256(b"api bytes").hexdigest())
        download = self.client.get(f"/api/storage/download?path={source}", headers=analyst_headers)
        self.assertEqual(download.status_code, 200)
        self.assertEqual(download.data, b"api bytes")

        analyst_move = self.client.post(
            "/api/storage/move",
            json={"source": source, "destination": "reports/api-workflow/moved.txt"},
            headers=analyst_headers,
        )
        self.assertEqual(analyst_move.status_code, 403)
        analyst_delete = self.client.delete(
            f"/api/storage/path?path={source}", headers=analyst_headers
        )
        self.assertEqual(analyst_delete.status_code, 403)

        moved_path = "reports/api-workflow/moved.txt"
        moved = self.client.post(
            "/api/storage/move",
            json={"source": source, "destination": moved_path},
            headers=admin_headers,
        )
        self.assertEqual(moved.status_code, 200, moved.get_json())
        deleted = self.client.delete(
            f"/api/storage/path?path={moved_path}", headers=admin_headers
        )
        self.assertEqual(deleted.status_code, 200, deleted.get_json())

    def test_api_rejects_traversal_root_destruction_and_outside_paths(self):
        headers = self.headers(self.admin_token)
        for path in ("../secret", "/tmp/secret", "C:/Windows/system.ini", "raw/\x00bad"):
            with self.subTest(path=path):
                response = self.client.get("/api/storage/browse", query_string={"path": path}, headers=headers)
                self.assertEqual(response.status_code, 400, response.get_json())
        delete_root = self.client.delete("/api/storage/path?path=/", headers=headers)
        self.assertEqual(delete_root.status_code, 400, delete_root.get_json())
        move_root = self.client.post(
            "/api/storage/move",
            json={"source": "/", "destination": "raw/root"},
            headers=headers,
        )
        self.assertEqual(move_root.status_code, 400, move_root.get_json())

    def test_unavailable_mode_returns_503_and_no_fake_directories(self):
        disabled = build_storage(settings(self.storage_root, hdfs=False, local=False))
        with unittest.mock.patch("routes.get_storage", return_value=disabled):
            status = self.client.get("/api/storage/status", headers=self.headers(self.admin_token))
            browse = self.client.get("/api/storage/browse", headers=self.headers(self.admin_token))
            overview = self.client.get("/api/public/platform-overview")
        self.assertEqual(status.status_code, 200)
        self.assertEqual(status.get_json()["data"]["status"], "disabled")
        self.assertEqual(browse.status_code, 503)
        self.assertNotIn("entries", browse.get_json().get("data", {}))
        self.assertEqual(overview.status_code, 200)
        self.assertEqual(overview.get_json()["data"]["integration"]["storage"]["status"], "disabled")

    def test_enabled_unreachable_hdfs_is_honest_and_database_ingestion_continues(self):
        client = MagicMock()
        client.status.side_effect = ConnectionError("machine-specific connection detail")
        unavailable_hdfs = HdfsStorageAdapter(
            settings(self.storage_root, hdfs=True, local=True),
            client_factory=lambda: client,
        )
        with unittest.mock.patch("routes.get_storage", return_value=unavailable_hdfs):
            status = self.client.get("/api/storage/status", headers=self.headers(self.admin_token))
            browse = self.client.get("/api/storage/browse", headers=self.headers(self.admin_token))
            overview = self.client.get("/api/public/platform-overview")
        self.assertEqual(status.status_code, 200)
        self.assertEqual(status.get_json()["data"]["status"], "unavailable")
        self.assertEqual(status.get_json()["data"]["selected_backend"], "hdfs")
        self.assertNotIn("machine-specific", json.dumps(status.get_json()))
        self.assertEqual(browse.status_code, 503)
        self.assertNotIn("entries", browse.get_json().get("data", {}))
        self.assertEqual(overview.status_code, 200)
        self.assertEqual(overview.get_json()["data"]["integration"]["hdfs"]["status"], "unavailable")

        content = (
            "student_id,full_name,email,course,semester,current_score,attendance_percentage,dropout_status\n"
            "STORAGE-OFFLINE-001,Synthetic Offline Student,storage-offline-001@example.invalid,Computing,3,83,91,retained\n"
        ).encode()
        with unittest.mock.patch("storage.artifacts.get_storage", return_value=unavailable_hdfs):
            validation = self.client.post(
                "/api/datasets/validate",
                data={"file": (io.BytesIO(content), "synthetic_hdfs_offline.csv", "text/csv")},
                content_type="multipart/form-data",
                headers=self.headers(self.admin_token),
            )
        self.assertEqual(validation.status_code, 201, validation.get_json())
        data = validation.get_json()["data"]
        self.assertFalse(data["storage"]["success"])
        self.assertEqual(data["storage"]["storage_status"], "unavailable")
        confirmation = self.client.post(
            f"/api/ingestion-jobs/{data['ingestion_job_id']}/confirm",
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(confirmation.status_code, 200, confirmation.get_json())

    def test_ingestion_stores_verified_artifacts_metadata_and_retry(self):
        student_id = "STORAGE-ING-001"
        content = (
            "student_id,full_name,email,course,semester,current_score,attendance_percentage,dropout_status\n"
            f"{student_id},Synthetic Storage Student,{student_id.lower()}@example.invalid,Computer Science,1,81,92,retained\n"
        ).encode()
        validation = self.client.post(
            "/api/datasets/validate",
            data={"file": (io.BytesIO(content), "synthetic_storage.csv", "text/csv")},
            content_type="multipart/form-data",
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(validation.status_code, 201, validation.get_json())
        payload = validation.get_json()["data"]
        self.assertTrue(payload["storage"]["success"])
        self.assertEqual(payload["storage"]["storage_backend"], "local_demo")
        dataset_id = payload["dataset_id"]

        detail = self.client.get(
            f"/api/datasets/{dataset_id}", headers=self.headers(self.admin_token)
        )
        self.assertEqual(detail.status_code, 200, detail.get_json())
        dataset = detail.get_json()["data"]
        self.assertEqual(dataset["storage_status"], "local_demo")
        self.assertEqual(dataset["integrity_status"], "verified")
        self.assertEqual(dataset["source_checksum"], hashlib.sha256(content).hexdigest())
        self.assertNotIn(str(self.storage_root), json.dumps(dataset))

        raw_parent = dataset["raw_storage_path"].rsplit("/", 1)[0]
        linked_listing = self.client.get(
            "/api/storage/browse",
            query_string={"path": raw_parent},
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(linked_listing.status_code, 200, linked_listing.get_json())
        raw_entry = next(
            item for item in linked_listing.get_json()["data"]["entries"]
            if item["path"] == dataset["raw_storage_path"]
        )
        self.assertEqual(raw_entry["dataset_links"][0]["dataset_id"], dataset_id)
        self.assertEqual(raw_entry["dataset_links"][0]["version_label"], dataset["version_label"])
        self.assertEqual(raw_entry["dataset_links"][0]["valid_rows"], 1)

        adapter = build_storage(settings(self.storage_root))
        expected_paths = (
            dataset["raw_storage_path"],
            dataset["validated_storage_path"],
            dataset["rejected_storage_path"],
            dataset["metadata_storage_path"],
        )
        self.assertTrue(all(adapter.exists(path) for path in expected_paths))
        metadata = json.loads(adapter.read_text(dataset["metadata_storage_path"]))
        self.assertEqual(metadata["dataset_id"], dataset_id)
        self.assertEqual(metadata["storage_backend"], "local_demo")
        self.assertNotIn(str(self.storage_root), json.dumps(metadata))

        retry = self.client.post(
            f"/api/datasets/{dataset_id}/retry-storage",
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(retry.status_code, 200, retry.get_json())
        self.assertEqual(retry.get_json()["data"]["integrity_status"], "verified")

    def test_failed_external_write_does_not_change_completed_ingestion_records(self):
        content = (
            "student_id,full_name,email,course,semester,current_score,attendance_percentage,dropout_status\n"
            "STORAGE-FAIL-001,Synthetic Failure Student,storage-fail-001@example.invalid,Data Science,2,79,88,retained\n"
        ).encode()
        validation = self.client.post(
            "/api/datasets/validate",
            data={"file": (io.BytesIO(content), "synthetic_storage_failure.csv", "text/csv")},
            content_type="multipart/form-data",
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(validation.status_code, 201, validation.get_json())
        validation_data = validation.get_json()["data"]
        dataset_id = validation_data["dataset_id"]
        confirmation = self.client.post(
            f"/api/ingestion-jobs/{validation_data['ingestion_job_id']}/confirm",
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(confirmation.status_code, 200, confirmation.get_json())

        connection = database.get_db_connection()
        try:
            counts_before = {
                table: connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
                for table in ("students", "ingestion_staged_rows", "ingestion_jobs")
            }
        finally:
            connection.close()
        real = build_storage(settings(self.storage_root))
        failing = MagicMock()
        failing.selected_backend = "hdfs"
        failing.display_name = "HDFS"
        failing.paths = real.paths
        failing.health_check.return_value = {
            "status": "connected", "selected_backend": "hdfs", "display_name": "HDFS"
        }
        failing.ensure_project_directories.return_value = {"project_directories_ready": True}
        failing.upload_bytes.side_effect = StorageUnavailableError("The configured WebHDFS write failed.")
        failing.exists.return_value = False
        result = persist_dataset_artifacts(
            dataset_id,
            current_user={"id": 1, "email": Config.DEMO_ADMIN_EMAIL, "role": "super_admin"},
            storage=failing,
        )
        self.assertFalse(result["success"])
        self.assertEqual(result["storage_status"], "unavailable")

        connection = database.get_db_connection()
        try:
            counts_after = {
                table: connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
                for table in counts_before
            }
            stored = connection.execute(
                "SELECT storage_status, storage_error FROM datasets WHERE id = ?", (dataset_id,)
            ).fetchone()
        finally:
            connection.close()
        self.assertEqual(counts_after, counts_before)
        self.assertEqual(stored["storage_status"], "unavailable")
        self.assertNotIn("Traceback", stored["storage_error"])

    def test_test_database_and_filesystem_are_isolated(self):
        self.assertEqual(Path(Config.DATABASE_PATH).resolve(), self.database_path.resolve())
        self.assertTrue(self.storage_root.resolve().is_relative_to(self.temp.resolve()))


if __name__ == "__main__":
    unittest.main()
