import os
import tempfile
import unittest
import uuid
from pathlib import Path


TEST_DATABASE = str(Path(tempfile.gettempdir()) / "edupredict_audit_evidence.db")
os.environ["DATABASE_PATH"] = TEST_DATABASE
os.environ["AUTO_SEED_DEMO_DATA"] = "true"
os.environ["SECRET_KEY"] = "audit-evidence-test-signing-key-long-enough"
os.environ["APP_ENV"] = "testing"

from config import Config  # noqa: E402
from main import app  # noqa: E402
import database  # noqa: E402
from orm import dispose_engines  # noqa: E402


class TestDetailedAuditEvidence(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Config.DATABASE_URL = None
        Config.DATABASE_PATH = TEST_DATABASE
        dispose_engines()
        for suffix in ("", "-wal", "-shm"):
            try:
                Path(f"{TEST_DATABASE}{suffix}").unlink()
            except FileNotFoundError:
                pass
        database.init_db(seed_demo=True)
        cls.client = app.test_client()

    @classmethod
    def tearDownClass(cls):
        dispose_engines()
        for suffix in ("", "-wal", "-shm"):
            try:
                Path(f"{TEST_DATABASE}{suffix}").unlink()
            except FileNotFoundError:
                pass

    def login(self, email, password):
        response = self.client.post("/api/auth/login", json={"email": email, "password": password})
        self.assertEqual(response.status_code, 200, response.get_json())
        return response.get_json()["token"]

    @staticmethod
    def headers(token):
        return {"Authorization": f"Bearer {token}"}

    def test_filters_exports_role_scope_metadata_and_critical_alert(self):
        marker = f"AUDIT-DETAIL-{uuid.uuid4().hex[:10]}"
        database.log_activity(
            Config.DEMO_ADMIN_EMAIL,
            "ML Training Failed",
            f"={marker} failed safely",
            "10.20.30.40",
            actor_role="super_admin",
            category="data_pipeline",
            event_status="failed",
            severity="high",
            entity_type="training_job",
            entity_id=marker,
            entity_name="Synthetic training verification",
            job_id=marker,
            metadata={"dataset_id": 77, "target": "dropout_status", "password": "must-not-be-stored"},
            changed_fields={"status": {"old": "running", "new": "failed"}},
            user_agent="AuditTestBrowser/1.0",
        )
        admin_token = self.login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        response = self.client.get(
            "/api/audit-logs",
            query_string={
                "search": marker,
                "category": "data_pipeline",
                "severity": "high",
                "event_status": "failed",
                "dataset_id": 77,
                "job_id": marker,
                "per_page": 50,
                "days": 0,
            },
            headers=self.headers(admin_token),
        )
        self.assertEqual(response.status_code, 200, response.get_json())
        data = response.get_json()["data"]
        self.assertEqual(data["pagination"]["total"], 1)
        self.assertEqual(data["summary"]["high_count"], 1)
        record = data["records"][0]
        self.assertEqual(record["entity"]["job_id"], marker)
        self.assertEqual(record["metadata"]["dataset_id"], 77)
        self.assertNotIn("password", record["metadata"])
        self.assertEqual(record["changed_fields"]["status"]["new"], "failed")
        self.assertEqual(record["ip_address"], "10.20.30.40")
        self.assertEqual(record["device_info"], "AuditTestBrowser/1.0")

        csv_response = self.client.get(
            "/api/audit-logs/export.csv",
            query_string={"search": marker, "days": 0},
            headers=self.headers(admin_token),
        )
        self.assertEqual(csv_response.status_code, 200)
        self.assertEqual(csv_response.mimetype, "text/csv")
        csv_text = csv_response.data.decode("utf-8-sig")
        self.assertIn(marker, csv_text)
        self.assertIn(f"'={marker}", csv_text)

        report_data = self.client.get(
            "/api/audit-logs/export-data",
            query_string={"search": marker, "days": 0},
            headers=self.headers(admin_token),
        )
        self.assertEqual(report_data.status_code, 200, report_data.get_json())
        self.assertGreaterEqual(report_data.get_json()["data"]["record_count"], 1)

        analyst_token = self.login(Config.DEMO_ANALYST_EMAIL, Config.DEMO_ANALYST_PASSWORD)
        analyst_view = self.client.get(
            "/api/audit-logs",
            query_string={"search": marker, "days": 0},
            headers=self.headers(analyst_token),
        )
        self.assertEqual(analyst_view.status_code, 200, analyst_view.get_json())
        self.assertEqual(analyst_view.get_json()["data"]["pagination"]["total"], 1)
        self.assertIsNone(analyst_view.get_json()["data"]["records"][0]["ip_address"])
        analyst_identity = self.client.get(
            "/api/audit-logs",
            query_string={"search": marker, "category": "identity", "days": 0},
            headers=self.headers(analyst_token),
        )
        self.assertEqual(analyst_identity.get_json()["data"]["pagination"]["total"], 0)

        teacher_marker = f"TEACHER-AUDIT-{uuid.uuid4().hex[:8]}"
        database.log_activity(
            Config.DEMO_TEACHER_EMAIL,
            "Attendance Updated",
            teacher_marker,
            "127.0.0.1",
            category="academic",
            event_status="completed",
            severity="low",
            entity_type="user",
            entity_name="Assigned student",
        )
        teacher_token = self.login(Config.DEMO_TEACHER_EMAIL, Config.DEMO_TEACHER_PASSWORD)
        teacher_view = self.client.get(
            "/api/audit-logs",
            query_string={"search": teacher_marker, "days": 0},
            headers=self.headers(teacher_token),
        )
        self.assertEqual(teacher_view.status_code, 200, teacher_view.get_json())
        self.assertEqual(teacher_view.get_json()["data"]["pagination"]["total"], 1)
        self.assertEqual(
            teacher_view.get_json()["data"]["records"][0]["actor_email"],
            Config.DEMO_TEACHER_EMAIL,
        )

        student_token = self.login(Config.DEMO_STUDENT_EMAIL, Config.DEMO_STUDENT_PASSWORD)
        denied = self.client.get("/api/audit-logs", headers=self.headers(student_token))
        self.assertEqual(denied.status_code, 403, denied.get_json())
        connection = database.get_db_connection()
        try:
            denied_count = connection.execute(
                "SELECT COUNT(*) FROM audit_trail WHERE action_type='Unauthorized Access Denied' "
                "AND user_email=? AND severity='high' AND event_status='denied'",
                (Config.DEMO_STUDENT_EMAIL,),
            ).fetchone()[0]
            notification_count = connection.execute(
                "SELECT COUNT(*) FROM notifications WHERE category='audit' "
                "AND title LIKE 'Unauthorized Access Denied:%'"
            ).fetchone()[0]
        finally:
            connection.close()
        self.assertGreaterEqual(denied_count, 1)
        self.assertGreaterEqual(notification_count, 1)


if __name__ == "__main__":
    unittest.main()

