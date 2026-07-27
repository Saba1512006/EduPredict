import os
import tempfile
import unittest
from pathlib import Path


TEST_DATABASE = str(Path(tempfile.gettempdir()) / "edupredict_realtime_ingestion.db")
os.environ["DATABASE_PATH"] = TEST_DATABASE
os.environ["AUTO_SEED_DEMO_DATA"] = "true"
os.environ["SECRET_KEY"] = "realtime-event-test-signing-key-at-least-32-bytes"
os.environ["APP_ENV"] = "testing"
os.environ["HDFS_ENABLED"] = "false"
os.environ["HDFS_LOCAL_DEMO_ENABLED"] = "false"

for suffix in ("", "-wal", "-shm"):
    try:
        Path(f"{TEST_DATABASE}{suffix}").unlink()
    except FileNotFoundError:
        pass

from config import Config  # noqa: E402
from main import app  # noqa: E402
import database  # noqa: E402
from orm import dispose_engines  # noqa: E402


class TestRealtimeEducationalEventIngestion(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Config.DATABASE_URL = None
        Config.DATABASE_PATH = TEST_DATABASE
        Config.AUTO_SEED_DEMO_DATA = True
        Config.HDFS_ENABLED = False
        Config.HDFS_LOCAL_DEMO_ENABLED = False
        dispose_engines()
        database.init_db(seed_demo=True)
        cls.client = app.test_client()
        cls.admin_token = cls._login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        cls.analyst_token = cls._login(
            Config.DEMO_ANALYST_EMAIL, Config.DEMO_ANALYST_PASSWORD
        )
        cls.teacher_token = cls._login(
            Config.DEMO_TEACHER_EMAIL, Config.DEMO_TEACHER_PASSWORD
        )
        cls.student_token = cls._login(
            Config.DEMO_STUDENT_EMAIL, Config.DEMO_STUDENT_PASSWORD
        )

    @classmethod
    def tearDownClass(cls):
        dispose_engines()
        for suffix in ("", "-wal", "-shm"):
            try:
                Path(f"{TEST_DATABASE}{suffix}").unlink()
            except FileNotFoundError:
                pass

    @classmethod
    def _login(cls, email, password):
        response = cls.client.post(
            "/api/auth/login", json={"email": email, "password": password}
        )
        if response.status_code != 200:
            raise AssertionError(response.get_json())
        return response.get_json()["token"]

    @staticmethod
    def headers(token):
        return {"Authorization": f"Bearer {token}"}

    def setUp(self):
        connection = database.get_db_connection(enforce_foreign_keys=False)
        try:
            connection.execute("DELETE FROM educational_events")
            connection.execute(
                "DELETE FROM academic_records WHERE term='EVENT-TEST'"
            )
            connection.execute(
                "DELETE FROM lms_activity_records WHERE activity_date='2026-07-18'"
            )
            connection.execute(
                "DELETE FROM audit_trail WHERE action_type='Educational Event Processed'"
            )
            connection.commit()
        finally:
            connection.close()

    def test_admin_event_batch_is_processed_persisted_and_idempotent(self):
        payload = {
            "events": [
                {
                    "event_key": "event.academic.001",
                    "event_type": "academic.record",
                    "source": "authorized-sis-test",
                    "payload": {
                        "student_id": "ST1001",
                        "course_code": "CS-302",
                        "term": "EVENT-TEST",
                        "credit_hours": 3,
                        "marks": 84,
                        "grade": "B+",
                        "grade_points": 3.3,
                    },
                },
                {
                    "event_key": "event.lms.001",
                    "event_type": "lms.activity",
                    "source": "authorized-lms-test",
                    "payload": {
                        "student_id": "ST1001",
                        "activity_date": "2026-07-18",
                        "login_count": 4,
                        "click_count": 22,
                        "minutes_active": 47,
                        "assignments_submitted": 1,
                    },
                },
            ]
        }
        created = self.client.post(
            "/api/stream/events",
            json=payload,
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(created.status_code, 201, created.get_json())
        result = created.get_json()["data"]
        self.assertEqual(result["processed"], 2)
        self.assertEqual(result["duplicates"], 0)
        self.assertFalse(result["distributed_streaming"])
        self.assertIsNone(result["message_broker"])

        connection = database.get_db_connection()
        try:
            self.assertEqual(
                connection.execute("SELECT COUNT(*) FROM educational_events").fetchone()[0],
                2,
            )
            self.assertEqual(
                connection.execute(
                    "SELECT COUNT(*) FROM academic_records WHERE student_id='ST1001' AND term='EVENT-TEST'"
                ).fetchone()[0],
                1,
            )
            self.assertEqual(
                connection.execute(
                    "SELECT login_count FROM lms_activity_records WHERE student_id='ST1001' AND activity_date='2026-07-18'"
                ).fetchone()[0],
                4,
            )
        finally:
            connection.close()

        duplicate = self.client.post(
            "/api/stream/events",
            json=payload,
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(duplicate.status_code, 200, duplicate.get_json())
        self.assertEqual(duplicate.get_json()["data"]["processed"], 0)
        self.assertEqual(duplicate.get_json()["data"]["duplicates"], 2)

        history = self.client.get(
            "/api/stream/events", headers=self.headers(self.analyst_token)
        )
        self.assertEqual(history.status_code, 200, history.get_json())
        self.assertEqual(len(history.get_json()["data"]["events"]), 2)

    def test_role_and_schema_rules_are_backend_enforced(self):
        student = self.client.post(
            "/api/stream/events",
            json={"events": []},
            headers=self.headers(self.student_token),
        )
        self.assertEqual(student.status_code, 403)

        analyst_attendance = self.client.post(
            "/api/stream/events",
            json={
                "events": [{
                    "event_key": "event.attendance.denied",
                    "event_type": "attendance.mark",
                    "source": "analyst-test",
                    "payload": {
                        "session_id": 1,
                        "student_id": "ST1001",
                        "status": "Present",
                    },
                }]
            },
            headers=self.headers(self.analyst_token),
        )
        self.assertEqual(analyst_attendance.status_code, 403)

        invalid = self.client.post(
            "/api/stream/events",
            json={
                "events": [{
                    "event_key": "event.academic.invalid",
                    "event_type": "academic.record",
                    "source": "authorized-sis-test",
                    "payload": {
                        "student_id": "ST1001",
                        "course_code": "CS-302",
                        "term": "EVENT-TEST",
                        "marks": 140,
                    },
                }]
            },
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(invalid.status_code, 422)
        connection = database.get_db_connection()
        try:
            self.assertEqual(
                connection.execute("SELECT COUNT(*) FROM educational_events").fetchone()[0],
                0,
            )
        finally:
            connection.close()

    def test_teacher_can_process_attendance_only_for_owned_session(self):
        connection = database.get_db_connection()
        try:
            teacher = connection.execute(
                "SELECT id FROM users WHERE email = ?",
                (Config.DEMO_TEACHER_EMAIL,),
            ).fetchone()
            attendance_session = connection.execute(
                "SELECT id FROM attendance_sessions WHERE teacher_id = ? ORDER BY id LIMIT 1",
                (teacher["id"],),
            ).fetchone()
        finally:
            connection.close()
        self.assertIsNotNone(attendance_session)

        response = self.client.post(
            "/api/stream/events",
            json={
                "events": [{
                    "event_key": "event.attendance.teacher.001",
                    "event_type": "attendance.mark",
                    "source": "teacher-portal",
                    "payload": {
                        "session_id": attendance_session["id"],
                        "student_id": "ST1001",
                        "status": "Late",
                        "edit_reason": "Recorded during the live class.",
                    },
                }]
            },
            headers=self.headers(self.teacher_token),
        )
        self.assertEqual(response.status_code, 201, response.get_json())
        connection = database.get_db_connection()
        try:
            mark = connection.execute(
                """
                SELECT status
                  FROM attendance_records
                 WHERE session_id = ? AND student_id = 'ST1001'
                """,
                (attendance_session["id"],),
            ).fetchone()
        finally:
            connection.close()
        self.assertEqual(mark["status"], "Late")


if __name__ == "__main__":
    unittest.main()

