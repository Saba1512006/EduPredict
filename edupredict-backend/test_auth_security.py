import datetime
import base64
import io
import os
import tempfile
import unittest
import uuid
from pathlib import Path


TEST_DATABASE = str(Path(tempfile.gettempdir()) / "edupredict_auth_security.db")
os.environ["DATABASE_PATH"] = TEST_DATABASE
os.environ["AUTO_SEED_DEMO_DATA"] = "true"
os.environ["SECRET_KEY"] = "phase-three-test-signing-key-not-for-production-use"
os.environ["APP_ENV"] = "testing"

for suffix in ("", "-wal", "-shm"):
    try:
        Path(f"{TEST_DATABASE}{suffix}").unlink()
    except FileNotFoundError:
        pass

import jwt  # noqa: E402
from config import Config  # noqa: E402
from main import app  # noqa: E402
import database  # noqa: E402
from orm import dispose_engines  # noqa: E402


class TestAuthenticationSecurity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Config.DATABASE_URL = None
        Config.DATABASE_PATH = TEST_DATABASE
        Config.LOCAL_AUDIT_LOG_PATH = str(
            Path(tempfile.gettempdir()) / "edupredict_auth_security_audit.json"
        )
        dispose_engines()
        for suffix in ("", "-wal", "-shm"):
            try:
                Path(f"{TEST_DATABASE}{suffix}").unlink()
            except FileNotFoundError:
                pass
        try:
            Path(Config.LOCAL_AUDIT_LOG_PATH).unlink()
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
        try:
            Path(Config.LOCAL_AUDIT_LOG_PATH).unlink()
        except FileNotFoundError:
            pass

    def login(self, email, password):
        response = self.client.post(
            "/api/auth/login", json={"email": email, "password": password}
        )
        self.assertEqual(response.status_code, 200, response.get_json())
        return response.get_json()["token"]

    @staticmethod
    def headers(token):
        return {"Authorization": f"Bearer {token}"}

    def signed_token(self, email, role, version, expires_delta):
        now = datetime.datetime.now(datetime.timezone.utc)
        return jwt.encode(
            {
                "sub": email,
                "role": role,
                "ver": version,
                "iat": now,
                "nbf": now - datetime.timedelta(seconds=1),
                "exp": now + expires_delta,
                "iss": Config.JWT_ISSUER,
                "aud": Config.JWT_AUDIENCE,
                "jti": str(uuid.uuid4()),
            },
            Config.SECRET_KEY,
            algorithm=Config.JWT_ALGORITHM,
        )

    def test_passwords_are_hashed_and_identity_response_is_safe(self):
        connection = database.get_db_connection()
        try:
            row = connection.execute(
                "SELECT password_hash FROM users WHERE email = ?",
                (Config.DEMO_ADMIN_EMAIL,),
            ).fetchone()
        finally:
            connection.close()

        self.assertIsNotNone(row)
        self.assertNotEqual(row["password_hash"], Config.DEMO_ADMIN_PASSWORD)

        token = self.login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        response = self.client.get("/api/auth/me", headers=self.headers(token))
        self.assertEqual(response.status_code, 200)
        user = response.get_json()["user"]
        self.assertNotIn("password", user)
        self.assertNotIn("password_hash", user)
        self.assertNotIn("token_version", user)

    def test_failed_logins_are_persistently_rate_limited_without_raw_identifiers(self):
        old_max = Config.LOGIN_RATE_LIMIT_MAX_FAILURES
        old_window = Config.LOGIN_RATE_LIMIT_WINDOW_SECONDS
        old_lockout = Config.LOGIN_LOCKOUT_SECONDS
        remote = {"REMOTE_ADDR": "198.51.100.24"}
        connection = database.get_db_connection()
        try:
            connection.execute("DELETE FROM auth_login_limits")
            connection.commit()
        finally:
            connection.close()

        try:
            Config.LOGIN_RATE_LIMIT_MAX_FAILURES = 3
            Config.LOGIN_RATE_LIMIT_WINDOW_SECONDS = 300
            Config.LOGIN_LOCKOUT_SECONDS = 60

            statuses = [
                self.client.post(
                    "/api/auth/login",
                    json={
                        "email": Config.DEMO_ADMIN_EMAIL,
                        "password": "definitely-wrong",
                    },
                    environ_base=remote,
                ).status_code
                for _ in range(3)
            ]
            self.assertEqual(statuses, [401, 401, 429])

            locked = self.client.post(
                "/api/auth/login",
                json={
                    "email": Config.DEMO_ADMIN_EMAIL,
                    "password": Config.DEMO_ADMIN_PASSWORD,
                },
                environ_base=remote,
            )
            self.assertEqual(locked.status_code, 429)
            self.assertGreater(int(locked.headers["Retry-After"]), 0)

            connection = database.get_db_connection()
            try:
                hashes = connection.execute(
                    "SELECT subject_hash FROM auth_login_limits"
                ).fetchall()
            finally:
                connection.close()
            self.assertEqual(len(hashes), 2)
            self.assertTrue(all(len(row["subject_hash"]) == 64 for row in hashes))
            self.assertTrue(
                all(Config.DEMO_ADMIN_EMAIL not in row["subject_hash"] for row in hashes)
            )

            connection = database.get_db_connection()
            try:
                connection.execute("DELETE FROM auth_login_limits")
                connection.commit()
            finally:
                connection.close()

            successful = self.client.post(
                "/api/auth/login",
                json={
                    "email": Config.DEMO_ADMIN_EMAIL,
                    "password": Config.DEMO_ADMIN_PASSWORD,
                },
                environ_base=remote,
            )
            self.assertEqual(successful.status_code, 200, successful.get_json())
        finally:
            Config.LOGIN_RATE_LIMIT_MAX_FAILURES = old_max
            Config.LOGIN_RATE_LIMIT_WINDOW_SECONDS = old_window
            Config.LOGIN_LOCKOUT_SECONDS = old_lockout
            connection = database.get_db_connection()
            try:
                connection.execute("DELETE FROM auth_login_limits")
                connection.commit()
            finally:
                connection.close()


    def test_missing_and_expired_tokens_return_401(self):
        missing = self.client.get("/api/auth/me")
        self.assertEqual(missing.status_code, 401)
        self.assertEqual(
            missing.get_json()["error"]["code"], "authentication_required"
        )

        user = database.get_user_by_email(Config.DEMO_STUDENT_EMAIL)
        expired_token = self.signed_token(
            user["email"], user["role"], user["token_version"], datetime.timedelta(seconds=-2)
        )
        expired = self.client.get(
            "/api/auth/me", headers=self.headers(expired_token)
        )
        self.assertEqual(expired.status_code, 401)
        self.assertEqual(expired.get_json()["error"]["code"], "token_expired")

    def test_database_role_wins_over_tampered_token_role(self):
        student = database.get_user_by_email(Config.DEMO_STUDENT_EMAIL)
        forged_role_token = self.signed_token(
            student["email"],
            "super_admin",
            student["token_version"],
            datetime.timedelta(minutes=5),
        )
        response = self.client.get(
            "/api/users/teachers", headers=self.headers(forged_role_token)
        )
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.get_json()["error"]["code"], "forbidden")

    def test_each_non_admin_role_is_blocked_from_admin_endpoint(self):
        credentials = (
            (Config.DEMO_TEACHER_EMAIL, Config.DEMO_TEACHER_PASSWORD),
            (Config.DEMO_STUDENT_EMAIL, Config.DEMO_STUDENT_PASSWORD),
            (Config.DEMO_ANALYST_EMAIL, Config.DEMO_ANALYST_PASSWORD),
        )
        for email, password in credentials:
            with self.subTest(email=email):
                token = self.login(email, password)
                response = self.client.get(
                    "/api/users/teachers", headers=self.headers(token)
                )
                self.assertEqual(response.status_code, 403)

    def test_logout_revokes_previously_issued_token(self):
        token = self.login(Config.DEMO_TEACHER_EMAIL, Config.DEMO_TEACHER_PASSWORD)
        logged_out = self.client.post("/api/auth/logout", headers=self.headers(token))
        self.assertEqual(logged_out.status_code, 200)

        reused = self.client.get("/api/auth/me", headers=self.headers(token))
        self.assertEqual(reused.status_code, 401)
        self.assertEqual(reused.get_json()["error"]["code"], "token_revoked")

    def test_new_accounts_enforce_password_policy(self):
        weak_success, weak_message = database.create_user(
            "weak-password-test@edupredict.com",
            "short",
            "Weak Password Test",
            "student",
            "Testing",
        )
        self.assertFalse(weak_success)
        self.assertIn("12", weak_message)

        strong_success, _message = database.create_user(
            "strong-password-test@edupredict.com",
            "Strong-Test-Password-2026!",
            "Strong Password Test",
            "student",
            "Testing",
        )
        self.assertTrue(strong_success)

    def test_student_profile_rejects_out_of_range_numeric_values(self):
        token = self.login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        response = self.client.post(
            "/api/users/students",
            headers=self.headers(token),
            json={
                "email": "invalid-profile@edupredict.com",
                "password": "Strong-Student-Password-2026!",
                "name": "Invalid Profile",
                "student_id": "INVALID-PROFILE",
                "department": "Computer Science",
                "semester": "Semester 1",
                "age": 20,
                "attendance": 101,
                "gpa": 5,
            },
        )
        self.assertEqual(response.status_code, 400, response.get_json())
        self.assertIn("Attendance", response.get_json()["message"])

    def test_soft_deactivation_preserves_student_history_and_can_reactivate(self):
        admin_token = self.login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        student = database.get_user_by_email(Config.DEMO_STUDENT_EMAIL)
        connection = database.get_db_connection()
        try:
            student_id = connection.execute(
                "SELECT student_id FROM students WHERE user_id=?", (student["id"],)
            ).fetchone()["student_id"]
            before = {
                "student": connection.execute(
                    "SELECT COUNT(*) count FROM students WHERE user_id=?", (student["id"],)
                ).fetchone()["count"],
                "academic": connection.execute(
                    "SELECT COUNT(*) count FROM academic_records WHERE student_id=?", (student_id,)
                ).fetchone()["count"],
                "attendance": connection.execute(
                    "SELECT COUNT(*) count FROM attendance_records WHERE student_id=?", (student_id,)
                ).fetchone()["count"],
                "lifecycle_status": connection.execute(
                    "SELECT status FROM students WHERE user_id=?", (student["id"],)
                ).fetchone()["status"],
            }
        finally:
            connection.close()

        try:
            deactivated = self.client.patch(
                f"/api/users/{student['id']}/status",
                headers=self.headers(admin_token),
                json={"active": False, "reason": "Verification of reversible deactivation."},
            )
            self.assertEqual(deactivated.status_code, 200, deactivated.get_json())
            blocked = self.client.post(
                "/api/auth/login",
                json={"email": Config.DEMO_STUDENT_EMAIL, "password": Config.DEMO_STUDENT_PASSWORD},
            )
            blocked_body = blocked.get_json()
            self.assertEqual(blocked.status_code, 403, blocked_body)
            self.assertEqual(blocked_body["error"]["code"], "account_deactivated")
            self.assertIn("deactivated", blocked_body["message"].lower())

            connection = database.get_db_connection()
            try:
                after = {
                    "student": connection.execute(
                        "SELECT COUNT(*) count FROM students WHERE user_id=?", (student["id"],)
                    ).fetchone()["count"],
                    "academic": connection.execute(
                        "SELECT COUNT(*) count FROM academic_records WHERE student_id=?", (student_id,)
                    ).fetchone()["count"],
                    "attendance": connection.execute(
                        "SELECT COUNT(*) count FROM attendance_records WHERE student_id=?", (student_id,)
                    ).fetchone()["count"],
                    "lifecycle_status": connection.execute(
                        "SELECT status FROM students WHERE user_id=?", (student["id"],)
                    ).fetchone()["status"],
                }
            finally:
                connection.close()
            self.assertEqual(after, before)
        finally:
            reactivated = self.client.patch(
                f"/api/users/{student['id']}/status",
                headers=self.headers(admin_token),
                json={"active": True, "reason": "Verification complete; restore access."},
            )
            self.assertEqual(reactivated.status_code, 200, reactivated.get_json())

    def test_support_request_is_persisted_scoped_and_audited(self):
        student_token = self.login(Config.DEMO_STUDENT_EMAIL, Config.DEMO_STUDENT_PASSWORD)
        created = self.client.post(
            "/api/support/requests",
            headers=self.headers(student_token),
            json={
                "subject": "Attendance record question",
                "description": "Please verify the attendance entry recorded for this week.",
                "priority": "normal",
            },
        )
        self.assertEqual(created.status_code, 201, created.get_json())
        ticket = created.get_json()["data"]
        self.assertTrue(ticket["ticket_key"].startswith("SUP-"))
        self.assertEqual(ticket["status"], "open")

        own_history = self.client.get(
            "/api/support/requests", headers=self.headers(student_token)
        )
        self.assertEqual(own_history.status_code, 200, own_history.get_json())
        self.assertIn(ticket["id"], [row["id"] for row in own_history.get_json()["data"]])

        admin_token = self.login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        all_history = self.client.get(
            "/api/support/requests", headers=self.headers(admin_token)
        )
        self.assertEqual(all_history.status_code, 200, all_history.get_json())
        self.assertIn(ticket["id"], [row["id"] for row in all_history.get_json()["data"]])
        admin_ticket = next(
            row for row in all_history.get_json()["data"] if row["id"] == ticket["id"]
        )
        self.assertEqual(admin_ticket["opened_by"]["email"], Config.DEMO_STUDENT_EMAIL)

        resolved = self.client.patch(
            f"/api/support/requests/{ticket['id']}",
            headers=self.headers(admin_token),
            json={"status": "resolved"},
        )
        self.assertEqual(resolved.status_code, 200, resolved.get_json())
        self.assertEqual(resolved.get_json()["data"]["status"], "resolved")
        self.assertIsNotNone(resolved.get_json()["data"]["closed_at"])

        connection = database.get_db_connection()
        try:
            audit_count = connection.execute(
                "SELECT COUNT(*) count FROM audit_trail WHERE description LIKE ?",
                (f"%{ticket['ticket_key']}%",),
            ).fetchone()["count"]
        finally:
            connection.close()
        self.assertEqual(audit_count, 2)

    def test_admin_audit_page_uses_real_database_records_and_is_role_protected(self):
        marker = f"AUDIT-FIXTURE-{uuid.uuid4().hex[:10]}"
        database.log_activity(
            Config.DEMO_ADMIN_EMAIL,
            "Deactivate User",
            f"Deactivated account for {marker}; historical records were preserved.",
            "127.0.0.1",
        )
        admin_token = self.login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        response = self.client.get(
            "/api/admin/audit-logs",
            query_string={"search": marker, "category": "identity", "days": 0},
            headers=self.headers(admin_token),
        )
        self.assertEqual(response.status_code, 200, response.get_json())
        data = response.get_json()["data"]
        self.assertEqual(data["pagination"]["total"], 1)
        self.assertEqual(data["records"][0]["action"], "Deactivate User")
        self.assertEqual(data["records"][0]["category"], "identity")
        self.assertEqual(data["records"][0]["record_status"], "recorded")
        self.assertIn(marker, data["records"][0]["description"])

        student_token = self.login(Config.DEMO_STUDENT_EMAIL, Config.DEMO_STUDENT_PASSWORD)
        forbidden = self.client.get(
            "/api/admin/audit-logs", headers=self.headers(student_token)
        )
        self.assertEqual(forbidden.status_code, 403, forbidden.get_json())

        invalid = self.client.get(
            "/api/admin/audit-logs?per_page=101", headers=self.headers(admin_token)
        )
        self.assertEqual(invalid.status_code, 400, invalid.get_json())

    def test_extended_teacher_profile_permissions_photo_and_status_reason(self):
        admin_token = self.login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        suffix = uuid.uuid4().hex[:8]
        email = f"teacher-profile-{suffix}@edupredict.com"
        employee_id = f"T-{suffix.upper()}"
        created = self.client.post(
            "/api/users/teachers",
            headers=self.headers(admin_token),
            json={
                "name": "Profile Verification Teacher",
                "email": email,
                "password": "Strong-Teacher-2026!",
                "employee_id": employee_id,
                "department": "Computer Science",
                "subject": "Software Architecture",
                "classes": "DS-A",
                "contact_number": "+92 300 1234567",
                "start_date": "2026-01-15",
                "profile_notes": "Assigned to retention analytics support.",
                "notification_preferences": {
                    "email_predictions": True,
                    "email_students": True,
                    "email_system": False,
                    "email_datasets": False,
                },
            },
        )
        self.assertEqual(created.status_code, 201, created.get_json())

        listing = self.client.get("/api/users/teachers", headers=self.headers(admin_token))
        row = next(item for item in listing.get_json()["teachers"] if item["email"] == email)
        self.assertEqual(row["contact_number"], "+92 300 1234567")
        self.assertEqual(str(row["start_date"]), "2026-01-15")
        self.assertEqual(row["created_by_email"], Config.DEMO_ADMIN_EMAIL)
        self.assertTrue(row["audit_tracking_id"].startswith("USER-"))
        self.assertIsInstance(row["role_permissions"], list)
        self.assertTrue(row["notification_preferences"]["email_predictions"])

        missing_reason = self.client.patch(
            f"/api/users/{row['user_id']}/status",
            headers=self.headers(admin_token),
            json={"active": False},
        )
        self.assertEqual(missing_reason.status_code, 400, missing_reason.get_json())

        deactivated = self.client.patch(
            f"/api/users/{row['user_id']}/status",
            headers=self.headers(admin_token),
            json={"active": False, "reason": "Teacher contract ended."},
        )
        self.assertEqual(deactivated.status_code, 200, deactivated.get_json())
        reactivated = self.client.patch(
            f"/api/users/{row['user_id']}/status",
            headers=self.headers(admin_token),
            json={"active": True, "reason": "Contract renewed."},
        )
        self.assertEqual(reactivated.status_code, 200, reactivated.get_json())

        invalid_photo = self.client.post(
            f"/api/users/{row['user_id']}/photo",
            headers=self.headers(admin_token),
            data={"photo": (io.BytesIO(b"not-an-image"), "fake.png", "image/png")},
            content_type="multipart/form-data",
        )
        self.assertEqual(invalid_photo.status_code, 400, invalid_photo.get_json())

        png = base64.b64decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZK1sAAAAASUVORK5CYII="
        )
        valid_photo = self.client.post(
            f"/api/users/{row['user_id']}/photo",
            headers=self.headers(admin_token),
            data={"photo": (io.BytesIO(png), "profile.png", "image/png")},
            content_type="multipart/form-data",
        )
        self.assertEqual(valid_photo.status_code, 200, valid_photo.get_json())
        photo_path = Path(__file__).resolve().parent / valid_photo.get_json()["photo_url"].replace("/api/", "")
        photo_path.unlink(missing_ok=True)

        connection = database.get_db_connection()
        try:
            audit_count = connection.execute(
                "SELECT COUNT(*) FROM audit_trail WHERE description LIKE ? AND action_type IN ('Deactivate User','Reactivate User')",
                (f"%{email}%",),
            ).fetchone()[0]
            active = connection.execute(
                "SELECT is_active FROM users WHERE id=?", (row["user_id"],)
            ).fetchone()[0]
        finally:
            connection.close()
        self.assertEqual(audit_count, 2)
        self.assertEqual(active, 1)

    def test_extended_student_and_analyst_metadata_are_persisted(self):
        admin_token = self.login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        suffix = uuid.uuid4().hex[:8]
        student_email = f"student-profile-{suffix}@edupredict.com"
        student = self.client.post(
            "/api/users/students",
            headers=self.headers(admin_token),
            json={
                "name": "Profile Verification Student",
                "email": student_email,
                "password": "Strong-Student-2026!",
                "student_id": f"ST-{suffix.upper()}",
                "department": "Software Engineering",
                "gender": "Not specified",
                "age": 21,
                "semester": "Semester 3",
                "attendance": 84,
                "gpa": 3.2,
                "lms_logins": 12,
                "study_hours": 8,
                "status": "Active",
                "enrollment_date": "2025-09-01",
                "batch": "2025-Fall",
                "guardian_contact": "+92 311 5551234",
                "performance_notes": "Requires no recorded intervention.",
                "extracurriculars": "Robotics club",
                "notification_preferences": {"email_predictions": True},
            },
        )
        self.assertEqual(student.status_code, 201, student.get_json())
        students = self.client.get("/api/users/students", headers=self.headers(admin_token))
        student_row = next(row for row in students.get_json()["students"] if row["email"] == student_email)
        self.assertEqual(student_row["batch"], "2025-Fall")
        self.assertEqual(student_row["guardian_contact"], "+92 311 5551234")
        self.assertEqual(student_row["extracurriculars"], "Robotics club")
        self.assertIn("risk_level", student_row)
        self.assertIn("enrolled_courses", student_row)
        self.assertEqual(student_row["created_by_email"], Config.DEMO_ADMIN_EMAIL)

        analyst_email = f"analyst-profile-{suffix}@edupredict.com"
        analyst = self.client.post(
            "/api/users/analysts",
            headers=self.headers(admin_token),
            json={
                "name": "Profile Verification Analyst",
                "email": analyst_email,
                "password": "Strong-Analyst-2026!",
                "analyst_id": f"AN-{suffix.upper()}",
                "department": "Computer Science",
                "status": "Active",
                "contact_number": "+92 322 1112233",
                "start_date": "2026-02-01",
                "access_scope": "all_authorized_datasets",
                "assigned_tasks": "Monthly retention report",
                "profile_notes": "Dataset access remains RBAC enforced.",
                "notification_preferences": {"email_datasets": True},
            },
        )
        self.assertEqual(analyst.status_code, 201, analyst.get_json())
        analysts = self.client.get("/api/users/analysts", headers=self.headers(admin_token))
        analyst_row = next(row for row in analysts.get_json()["analysts"] if row["email"] == analyst_email)
        self.assertEqual(analyst_row["access_scope"], "all_authorized_datasets")
        self.assertEqual(analyst_row["assigned_tasks"], "Monthly retention report")
        self.assertIsInstance(analyst_row["role_permissions"], list)

        invalid_contact = self.client.put(
            f"/api/users/{analyst_row['user_id']}",
            headers=self.headers(admin_token),
            json={
                "name": analyst_row["name"],
                "email": analyst_row["email"],
                "analyst_id": analyst_row["analyst_id"],
                "department": analyst_row["department"],
                "status": "Active",
                "contact_number": "not-a-phone",
            },
        )
        self.assertEqual(invalid_contact.status_code, 400, invalid_contact.get_json())

    def test_teacher_csv_import_validates_confirms_and_audits_transactionally(self):
        admin_token = self.login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        suffix = uuid.uuid4().hex[:8]
        password = "Secure@12345"
        csv_text = (
            "full_name,email,temporary_password,employee_id,department,primary_subject,assigned_classes,joining_date\n"
            f"Bulk Teacher,{suffix}@example.test,{password},T-{suffix},Computer Science,,,2026-01-10\n"
            f"Duplicate Teacher,{suffix}@example.test,{password},T-{suffix}-2,Computer Science,,,2026-01-11\n"
            f"Existing Teacher,{Config.DEMO_TEACHER_EMAIL},{password},T-{suffix}-3,Computer Science,,,2026-01-12\n"
        )
        validate = self.client.post(
            "/api/users/imports/validate",
            headers=self.headers(admin_token),
            data={
                "account_type": "teacher",
                "file": (io.BytesIO(csv_text.encode("utf-8")), "teachers.csv"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(validate.status_code, 200, validate.get_json())
        summary = validate.get_json()["data"]
        self.assertEqual(summary["total_rows"], 3)
        self.assertEqual(summary["valid_rows"], 1)
        self.assertEqual(summary["invalid_rows"], 2)
        self.assertGreaterEqual(summary["duplicate_rows"], 1)
        self.assertGreaterEqual(summary["existing_conflicts"], 1)
        self.assertNotIn(password, str(validate.get_json()))

        confirm = self.client.post(
            "/api/users/imports/confirm",
            headers=self.headers(admin_token),
            data={
                "account_type": "teacher",
                "checksum": summary["checksum"],
                "file": (io.BytesIO(csv_text.encode("utf-8")), "teachers.csv"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(confirm.status_code, 201, confirm.get_json())
        self.assertEqual(confirm.get_json()["data"]["inserted"], 1)
        teachers = self.client.get("/api/users/teachers", headers=self.headers(admin_token))
        self.assertTrue(any(row["employee_id"] == f"T-{suffix}" for row in teachers.get_json()["teachers"]))

        conn = database.get_db_connection()
        try:
            audit_count = conn.execute(
                "SELECT COUNT(*) FROM audit_trail WHERE action_type='Bulk Import Teachers'"
            ).fetchone()[0]
        finally:
            conn.close()
        self.assertGreaterEqual(audit_count, 1)

        repeated = self.client.post(
            "/api/users/imports/confirm",
            headers=self.headers(admin_token),
            data={
                "account_type": "teacher",
                "checksum": summary["checksum"],
                "file": (io.BytesIO(csv_text.encode("utf-8")), "teachers.csv"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(repeated.status_code, 409, repeated.get_json())

    def test_account_form_options_are_dynamic_unique_and_persist_teacher_classes(self):
        admin_token = self.login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        options_response = self.client.get(
            "/api/users/form-options", headers=self.headers(admin_token)
        )
        self.assertEqual(options_response.status_code, 200, options_response.get_json())
        options = options_response.get_json()["data"]
        department_names = [item["name"] for item in options["departments"]]
        self.assertEqual(len(department_names), len({name.casefold() for name in department_names}))
        self.assertIn("Computer Science", department_names)
        self.assertTrue(options["subjects"])
        self.assertTrue(options["classes"])
        self.assertEqual([item["label"] for item in options["semesters"]], [f"Semester {number}" for number in range(1, 9)])
        self.assertEqual(
            [item["label"] for item in options["student_statuses"]],
            ["Active", "On Leave", "Graduated", "Withdrawn"],
        )

        invalid_department = self.client.post(
            "/api/users/teachers",
            headers=self.headers(admin_token),
            json={
                "name": "Invalid Department Teacher",
                "email": f"invalid-department-{uuid.uuid4().hex[:8]}@example.test",
                "password": "Secure@12345",
                "employee_id": f"T-{uuid.uuid4().hex[:8]}",
                "department": "Compter Scince",
                "subject": options["subjects"][0]["name"],
                "class_assignments": [],
            },
        )
        self.assertEqual(invalid_department.status_code, 400, invalid_department.get_json())

        suffix = uuid.uuid4().hex[:8]
        selected_class = options["classes"][0]
        created = self.client.post(
            "/api/users/teachers",
            headers=self.headers(admin_token),
            json={
                "name": "Recorded Class Teacher",
                "email": f"recorded-class-{suffix}@example.test",
                "password": "Secure@12345",
                "employee_id": f"T-{suffix}",
                "department": selected_class["department"],
                "subject": selected_class["course_name"],
                "class_assignments": [selected_class["value"]],
            },
        )
        self.assertEqual(created.status_code, 201, created.get_json())
        teachers = self.client.get("/api/users/teachers", headers=self.headers(admin_token))
        teacher = next(row for row in teachers.get_json()["teachers"] if row["employee_id"] == f"T-{suffix}")
        self.assertEqual(teacher["class_assignment_keys"], selected_class["value"])
        self.assertIn(selected_class["course_code"], teacher["classes"])

    def test_student_reference_validation_nullable_metrics_and_lifecycle_audit(self):
        admin_token = self.login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        options = self.client.get(
            "/api/users/form-options", headers=self.headers(admin_token)
        ).get_json()["data"]
        suffix = uuid.uuid4().hex[:8]
        base = {
            "name": "Lifecycle Verification Student",
            "email": f"lifecycle-{suffix}@example.test",
            "password": "Secure@12345",
            "student_id": f"ST-{suffix}",
            "department": options["departments"][0]["name"],
            "gender": "Not specified",
            "age": 21,
            "attendance": 78,
            "gpa": 3.1,
            "status": "On Leave",
        }

        invalid_semester = self.client.post(
            "/api/users/students", headers=self.headers(admin_token),
            json={**base, "semester": "Semester 99"},
        )
        self.assertEqual(invalid_semester.status_code, 400, invalid_semester.get_json())

        invalid_status = self.client.post(
            "/api/users/students", headers=self.headers(admin_token),
            json={**base, "semester": options["semesters"][0]["label"], "status": "Demo Status"},
        )
        self.assertEqual(invalid_status.status_code, 400, invalid_status.get_json())

        created = self.client.post(
            "/api/users/students", headers=self.headers(admin_token),
            json={**base, "semester": options["semesters"][0]["label"]},
        )
        self.assertEqual(created.status_code, 201, created.get_json())
        listing = self.client.get("/api/users/students", headers=self.headers(admin_token))
        student = next(row for row in listing.get_json()["students"] if row["student_id"] == base["student_id"])
        self.assertEqual(student["status"], "On Leave")
        self.assertIsNone(student["lms_logins"])
        self.assertIsNone(student["study_hours"])

        updated = self.client.put(
            f"/api/users/{student['user_id']}", headers=self.headers(admin_token),
            json={
                **base,
                "password": None,
                "semester": options["semesters"][1]["label"],
                "status": "Graduated",
            },
        )
        self.assertEqual(updated.status_code, 200, updated.get_json())

        conn = database.get_db_connection()
        try:
            saved = conn.execute(
                "SELECT s.status, s.semester, s.lms_logins, s.study_hours, u.is_active "
                "FROM students s JOIN users u ON u.id=s.user_id WHERE s.user_id=?",
                (student["user_id"],),
            ).fetchone()
            audit = conn.execute(
                "SELECT description FROM audit_trail WHERE action_type='Update Student Lifecycle' "
                "ORDER BY id DESC LIMIT 1"
            ).fetchone()
        finally:
            conn.close()
        self.assertEqual(saved["status"], "Graduated")
        self.assertEqual(saved["semester"], options["semesters"][1]["label"])
        self.assertIsNone(saved["lms_logins"])
        self.assertIsNone(saved["study_hours"])
        self.assertEqual(saved["is_active"], 1)
        self.assertIn("On Leave to Graduated", audit["description"])
        self.assertIn("sign-in access was not changed", audit["description"])

    def test_analyst_csv_import_is_admin_only_and_uses_real_analyst_role(self):
        admin_token = self.login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        student_token = self.login(Config.DEMO_STUDENT_EMAIL, Config.DEMO_STUDENT_PASSWORD)
        suffix = uuid.uuid4().hex[:8]
        csv_text = (
            "analyst_name,email,password,analystid,department,access_scope,assigned_tasks,status\n"
            f"Bulk Analyst,{suffix}@example.test,Secure@12345,AN-{suffix},Computer Science,all_authorized_datasets,Retention report,Active\n"
        )
        denied = self.client.post(
            "/api/users/imports/validate",
            headers=self.headers(student_token),
            data={
                "account_type": "analyst",
                "file": (io.BytesIO(csv_text.encode("utf-8")), "analysts.csv"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(denied.status_code, 403, denied.get_json())

        invalid_extension = self.client.post(
            "/api/users/imports/validate",
            headers=self.headers(admin_token),
            data={
                "account_type": "analyst",
                "file": (io.BytesIO(csv_text.encode("utf-8")), "analysts.xlsx"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(invalid_extension.status_code, 400, invalid_extension.get_json())

        validate = self.client.post(
            "/api/users/imports/validate",
            headers=self.headers(admin_token),
            data={
                "account_type": "analyst",
                "file": (io.BytesIO(csv_text.encode("utf-8")), "analysts.csv"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(validate.status_code, 200, validate.get_json())
        summary = validate.get_json()["data"]
        self.assertEqual(summary["valid_rows"], 1)
        self.assertTrue(summary["mapped_aliases"])

        confirm = self.client.post(
            "/api/users/imports/confirm",
            headers=self.headers(admin_token),
            data={
                "account_type": "analyst",
                "checksum": summary["checksum"],
                "file": (io.BytesIO(csv_text.encode("utf-8")), "analysts.csv"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(confirm.status_code, 201, confirm.get_json())
        conn = database.get_db_connection()
        try:
            role = conn.execute(
                "SELECT role FROM users WHERE email=?", (f"{suffix}@example.test",)
            ).fetchone()[0]
            audit_count = conn.execute(
                "SELECT COUNT(*) FROM audit_trail WHERE action_type='Bulk Import Analysts'"
            ).fetchone()[0]
        finally:
            conn.close()
        self.assertEqual(role, "analyst_agent")
        self.assertGreaterEqual(audit_count, 1)



    def test_department_catalog_crud_is_admin_only_and_soft_deactivates(self):
        admin_token = self.login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        student_token = self.login(Config.DEMO_STUDENT_EMAIL, Config.DEMO_STUDENT_PASSWORD)

        denied = self.client.get('/api/departments', headers=self.headers(student_token))
        self.assertEqual(denied.status_code, 403)

        created = self.client.post(
            '/api/departments', headers=self.headers(admin_token),
            json={
                'code': 'QA-TEST', 'name': 'Quality Assurance Test',
                'faculty': 'Faculty of Verification', 'head_name': 'Test Head',
                'description': 'Created only in the isolated automated test database.',
            },
        )
        self.assertEqual(created.status_code, 201, created.get_json())
        duplicate = self.client.post(
            '/api/departments', headers=self.headers(admin_token),
            json={'code': 'QA-TEST', 'name': 'Another Name', 'faculty': 'Faculty of Verification'},
        )
        self.assertEqual(duplicate.status_code, 409)

        options = self.client.get('/api/users/form-options', headers=self.headers(admin_token))
        names = {item['name'] for item in options.get_json()['data']['departments']}
        self.assertIn('Quality Assurance Test', names)

        deactivated = self.client.patch(
            '/api/departments/QA-TEST/status', headers=self.headers(admin_token),
            json={'active': False},
        )
        self.assertEqual(deactivated.status_code, 200, deactivated.get_json())
        options = self.client.get('/api/users/form-options', headers=self.headers(admin_token))
        names = {item['name'] for item in options.get_json()['data']['departments']}
        self.assertNotIn('Quality Assurance Test', names)

        catalog = self.client.get('/api/departments', headers=self.headers(admin_token))
        record = next(item for item in catalog.get_json()['data']['departments'] if item['dept_code'] == 'QA-TEST')
        self.assertFalse(record['is_active'])
        connection = database.get_db_connection()
        try:
            actions = {
                row[0] for row in connection.execute(
                    "SELECT action_type FROM audit_trail WHERE entity_id='QA-TEST'"
                )
            }
        finally:
            connection.close()
        self.assertIn('Create Department', actions)
        self.assertIn('Deactivate Department', actions)

    def test_self_profile_is_role_scoped_editable_and_audited(self):
        admin_token = self.login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        student_token = self.login(Config.DEMO_STUDENT_EMAIL, Config.DEMO_STUDENT_PASSWORD)

        admin_profile = self.client.get('/api/profile', headers=self.headers(admin_token))
        self.assertEqual(admin_profile.status_code, 200, admin_profile.get_json())
        data = admin_profile.get_json()['data']['profile']
        self.assertEqual(data['email'], Config.DEMO_ADMIN_EMAIL)
        self.assertNotIn('password_hash', data)
        self.assertIn('audit_tracking_id', data)

        student_profile = self.client.get('/api/profile', headers=self.headers(student_token))
        self.assertEqual(student_profile.status_code, 200, student_profile.get_json())
        restricted = self.client.patch(
            '/api/profile', headers=self.headers(student_token),
            json={'name': 'Unauthorized Rename'},
        )
        self.assertEqual(restricted.status_code, 403)

        updated = self.client.patch(
            '/api/profile', headers=self.headers(admin_token),
            json={
                'name': data['name'], 'department': data['department'],
                'contact_number': '+92 300 5550101',
                'start_date': '2025-01-15',
                'notification_preferences': {
                    'email_predictions': True, 'email_students': False,
                    'email_system': True, 'email_datasets': True,
                },
            },
        )
        self.assertEqual(updated.status_code, 200, updated.get_json())
        self.assertEqual(updated.get_json()['data']['profile']['contact_number'], '+92 300 5550101')
        connection = database.get_db_connection()
        try:
            audit_count = connection.execute(
                "SELECT COUNT(*) FROM audit_trail WHERE action_type='Update Own Profile' AND user_email=?",
                (Config.DEMO_ADMIN_EMAIL,),
            ).fetchone()[0]
        finally:
            connection.close()
        self.assertGreaterEqual(audit_count, 1)

if __name__ == "__main__":
    unittest.main()
