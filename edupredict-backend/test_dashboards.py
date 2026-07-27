import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


TEST_DATABASE = str(Path(tempfile.gettempdir()) / "edupredict_phase10_dashboards.db")
os.environ["DATABASE_PATH"] = TEST_DATABASE
os.environ["DATABASE_URL"] = ""
os.environ["APP_ENV"] = "testing"
os.environ["AUTO_SEED_DEMO_DATA"] = "true"
os.environ["SECRET_KEY"] = "phase-ten-dashboard-test-signing-key"
os.environ["HDFS_ENABLED"] = "false"
os.environ["HDFS_LOCAL_DEMO_ENABLED"] = "false"

import database  # noqa: E402
from config import Config  # noqa: E402
from dashboard import service as dashboard_service  # noqa: E402
from main import app  # noqa: E402
from orm import dispose_engines  # noqa: E402
from storage.factory import reset_storage_factory  # noqa: E402


class TestRealRoleDashboardsAndEvents(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.original = {
            name: getattr(Config, name)
            for name in ("DATABASE_URL", "DATABASE_PATH", "HDFS_ENABLED", "HDFS_LOCAL_DEMO_ENABLED")
        }
        Config.DATABASE_URL = None
        Config.DATABASE_PATH = TEST_DATABASE
        Config.HDFS_ENABLED = False
        Config.HDFS_LOCAL_DEMO_ENABLED = False
        dispose_engines()
        reset_storage_factory()
        for suffix in ("", "-wal", "-shm"):
            Path(f"{TEST_DATABASE}{suffix}").unlink(missing_ok=True)
        database.init_db(seed_demo=True)
        cls.client = app.test_client()
        cls.tokens = {
            "admin": cls.login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD),
            "teacher": cls.login(Config.DEMO_TEACHER_EMAIL, Config.DEMO_TEACHER_PASSWORD),
            "student": cls.login(Config.DEMO_STUDENT_EMAIL, Config.DEMO_STUDENT_PASSWORD),
            "analyst": cls.login(Config.DEMO_ANALYST_EMAIL, Config.DEMO_ANALYST_PASSWORD),
        }
        cls.users = {
            role: database.get_user_by_email(email)
            for role, email in {
                "admin": Config.DEMO_ADMIN_EMAIL,
                "teacher": Config.DEMO_TEACHER_EMAIL,
                "student": Config.DEMO_STUDENT_EMAIL,
                "analyst": Config.DEMO_ANALYST_EMAIL,
            }.items()
        }

    @classmethod
    def tearDownClass(cls):
        dispose_engines()
        reset_storage_factory()
        for name, value in cls.original.items():
            setattr(Config, name, value)
        for suffix in ("", "-wal", "-shm"):
            Path(f"{TEST_DATABASE}{suffix}").unlink(missing_ok=True)

    @classmethod
    def login(cls, email, password):
        response = cls.client.post("/api/auth/login", json={"email": email, "password": password})
        if response.status_code != 200:
            raise AssertionError(response.get_json())
        return response.get_json()["token"]

    def headers(self, role):
        return {"Authorization": f"Bearer {self.tokens[role]}"}

    def test_admin_dashboard_uses_database_and_degrades_storage_honestly(self):
        response = self.client.get("/api/dashboards/admin", headers=self.headers("admin"))
        self.assertEqual(response.status_code, 200, response.get_json())
        data = response.get_json()["data"]
        connection = database.get_db_connection()
        try:
            self.assertEqual(data["counts"]["users"], connection.execute("SELECT COUNT(*) FROM users WHERE is_active=1").fetchone()[0])
            self.assertEqual(data["counts"]["students"], connection.execute("SELECT COUNT(*) FROM students").fetchone()[0])
            self.assertEqual(data["counts"]["datasets"], connection.execute("SELECT COUNT(*) FROM datasets").fetchone()[0])
        finally:
            connection.close()
        self.assertEqual(data["system_health"]["storage"]["status"], "disabled")
        with patch.object(dashboard_service, "get_storage", side_effect=ConnectionError("private endpoint detail")):
            degraded = self.client.get("/api/dashboards/admin", headers=self.headers("admin"))
        self.assertEqual(degraded.status_code, 200)
        storage = degraded.get_json()["data"]["system_health"]["storage"]
        self.assertEqual(storage["status"], "unavailable")
        self.assertNotIn("private endpoint", str(storage))

    def test_admin_dashboard_exposes_real_drilldown_and_job_evidence(self):
        connection = database.get_db_connection()
        try:
            connection.execute(
                """INSERT INTO datasets
                   (name, version, source_type, storage_uri, original_filename,
                    total_rows, valid_rows, invalid_rows, duplicate_rows, status,
                    created_by_user_id, storage_status, integrity_status, created_at)
                   VALUES ('dashboard-audit.csv','dashboard-audit-v1','csv','database://staged',
                           'dashboard-audit.csv',4,3,1,0,'completed',?,'unavailable',
                           'unavailable',CURRENT_TIMESTAMP)""",
                (self.users["admin"]["id"],),
            )
            dataset_id = connection.execute(
                "SELECT id FROM datasets WHERE name='dashboard-audit.csv'"
            ).fetchone()[0]
            connection.execute(
                """INSERT INTO ingestion_jobs
                   (job_key, dataset_id, requested_by_user_id, source_uri, source_type,
                    original_filename, status, rows_received, rows_accepted, rows_rejected,
                    created_at, started_at, completed_at, failure_reason)
                   VALUES ('dashboard-ingestion-audit',?,?, 'upload://dashboard-audit.csv','csv',
                           'dashboard-audit.csv','failed',4,3,1,CURRENT_TIMESTAMP,
                           CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,'Recorded validation failure')""",
                (dataset_id, self.users["admin"]["id"]),
            )
            connection.execute(
                """INSERT INTO hadoop_jobs
                   (job_id, name, status, dataset_id, requested_by_user_id, execution_mode,
                    queued_at, started_at, completed_at, error_log)
                   VALUES ('dashboard-mapreduce-audit','Dashboard audit job','failed',?,?,
                           'legacy_unverified',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,
                           CURRENT_TIMESTAMP,'Recorded Hadoop failure')""",
                (dataset_id, self.users["admin"]["id"]),
            )
            connection.execute(
                """INSERT INTO training_jobs
                   (job_key, dataset_id, requested_by_user_id, algorithm, status,
                    error_message, created_at, started_at, completed_at)
                   VALUES ('dashboard-training-audit',?,?,'RandomForestClassifier','failed',
                           'Recorded training failure',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,
                           CURRENT_TIMESTAMP)""",
                (dataset_id, self.users["admin"]["id"]),
            )
            connection.commit()

            response = self.client.get("/api/dashboards/admin", headers=self.headers("admin"))
            self.assertEqual(response.status_code, 200, response.get_json())
            data = response.get_json()["data"]
            dataset = next(row for row in data["datasets"] if row["id"] == dataset_id)
            self.assertEqual(dataset["source_type"], "csv")
            self.assertEqual(dataset["original_filename"], "dashboard-audit.csv")
            self.assertEqual(dataset["uploader_email"], self.users["admin"]["email"])
            ingestion = next(row for row in data["ingestion_jobs"] if row["job_key"] == "dashboard-ingestion-audit")
            self.assertEqual(ingestion["error_message"], "Recorded validation failure")
            mapreduce = next(row for row in data["mapreduce_jobs"] if row["job_id"] == "dashboard-mapreduce-audit")
            self.assertEqual(mapreduce["error_message"], "Recorded Hadoop failure")
            self.assertIsNotNone(mapreduce["started_at"])
            training = next(row for row in data["training_jobs"] if row["job_key"] == "dashboard-training-audit")
            self.assertEqual(training["error_message"], "Recorded training failure")
            self.assertIn("prediction_details", data)
            self.assertIn("alerts", data)
        finally:
            connection.execute("DELETE FROM training_jobs WHERE job_key='dashboard-training-audit'")
            connection.execute("DELETE FROM hadoop_jobs WHERE job_id='dashboard-mapreduce-audit'")
            connection.execute("DELETE FROM ingestion_jobs WHERE job_key='dashboard-ingestion-audit'")
            connection.execute("DELETE FROM datasets WHERE name='dashboard-audit.csv'")
            connection.commit()
            connection.close()

    def test_teacher_dashboard_is_assignment_scoped_and_legacy_summary_has_no_fake_schedule(self):
        response = self.client.get("/api/dashboards/teacher", headers=self.headers("teacher"))
        self.assertEqual(response.status_code, 200, response.get_json())
        data = response.get_json()["data"]
        connection = database.get_db_connection()
        try:
            allowed = {row[0] for row in connection.execute(
                """SELECT DISTINCT se.student_id FROM student_enrollments se
                   JOIN teacher_class_assignments tca ON tca.course_code=se.course_code
                        AND tca.semester_id=se.semester_id WHERE tca.teacher_id=?""",
                (self.users["teacher"]["id"],),
            )}
        finally:
            connection.close()
        self.assertEqual({row["student_id"] for row in data["students"]}, allowed)
        self.assertEqual(data["counts"]["authorized_students"], len(allowed))
        legacy = self.client.get("/api/v1/teacher/dashboard-summary", headers=self.headers("teacher"))
        self.assertEqual(legacy.status_code, 200)
        self.assertTrue(all("time_slot" not in row for row in legacy.get_json()["data"]["schedule"]))

    def test_student_dashboard_contains_only_linked_personal_records(self):
        response = self.client.get("/api/dashboards/student", headers=self.headers("student"))
        self.assertEqual(response.status_code, 200, response.get_json())
        data = response.get_json()["data"]
        self.assertEqual(data["profile"]["student_id"], "ST1001")
        self.assertEqual({row["student_id"] for row in data["prediction_history"] if "student_id" in row}, set())
        self.assertTrue(all("ST1002" not in str(value) for value in data.values()))
        self.assertIn("does not determine", data["decision_support_disclaimer"])
        self.assertTrue(data["recommendations"])

    def test_analyst_dashboard_reports_real_quality_model_and_pipeline_records(self):
        response = self.client.get("/api/dashboards/analyst", headers=self.headers("analyst"))
        self.assertEqual(response.status_code, 200, response.get_json())
        data = response.get_json()["data"]
        self.assertIn("dataset_quality", data)
        self.assertIn("storage", data)
        self.assertIn("mapreduce_jobs", data)
        self.assertIn("training_jobs", data)
        self.assertIn("predictions", data)
        self.assertNotIn("students", data)
        self.assertEqual(data["exports"][0]["path"], "/api/predictions/export.csv")

    def test_dashboard_role_isolation_is_backend_enforced(self):
        denied = (
            ("student", "admin"),
            ("student", "teacher"),
            ("teacher", "student"),
            ("teacher", "analyst"),
            ("analyst", "admin"),
        )
        for caller, dashboard in denied:
            with self.subTest(caller=caller, dashboard=dashboard):
                response = self.client.get(f"/api/dashboards/{dashboard}", headers=self.headers(caller))
                self.assertEqual(response.status_code, 403)

    def test_controlled_polling_delivers_only_persisted_role_scoped_events(self):
        connection = database.get_db_connection()
        try:
            student = connection.execute("SELECT student_id FROM students WHERE user_id=?", (self.users["student"]["id"],)).fetchone()[0]
            other = connection.execute("SELECT student_id FROM students WHERE student_id!=? ORDER BY id LIMIT 1", (student,)).fetchone()[0]
            connection.execute(
                """INSERT INTO risk_alerts
                   (alert_key, suppression_key, student_id, severity, reason, status,
                    recipient_role, recipient_user_id, created_at)
                   VALUES ('phase10-own-alert','phase10-own',?,'High','Recorded model threshold','unread','student',?,CURRENT_TIMESTAMP)""",
                (student, self.users["student"]["id"]),
            )
            connection.execute(
                """INSERT INTO risk_alerts
                   (alert_key, suppression_key, student_id, severity, reason, status,
                    recipient_role, recipient_user_id, created_at)
                   VALUES ('phase10-other-alert','phase10-other',?,'High','Other student record','unread','super_admin',?,CURRENT_TIMESTAMP)""",
                (other, self.users["admin"]["id"]),
            )
            connection.commit()
        finally:
            connection.close()
        response = self.client.get(
            "/api/dashboard/events?after=2000-01-01T00:00:00Z",
            headers=self.headers("student"),
        )
        self.assertEqual(response.status_code, 200, response.get_json())
        data = response.get_json()["data"]
        self.assertEqual(data["strategy"], "controlled_polling")
        self.assertGreaterEqual(data["next_poll_seconds"], 5)
        ids = {event["id"] for event in data["events"]}
        self.assertIn("risk-alert:" + str(self._alert_id("phase10-own-alert")), ids)
        self.assertNotIn("risk-alert:" + str(self._alert_id("phase10-other-alert")), ids)
        self.assertTrue(all(other not in event["message"] for event in data["events"]))
        invalid = self.client.get("/api/dashboard/events?after=not-a-date", headers=self.headers("student"))
        self.assertEqual(invalid.status_code, 400)

    @staticmethod
    def _alert_id(key):
        connection = database.get_db_connection()
        try:
            return connection.execute("SELECT id FROM risk_alerts WHERE alert_key=?", (key,)).fetchone()[0]
        finally:
            connection.close()


if __name__ == "__main__":
    unittest.main()
