import atexit
import hashlib
import io
import os
import shutil
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


TEST_DATABASE = str(Path(tempfile.gettempdir()) / "edupredict_ingestion.db")
TEST_STORAGE_PATH = tempfile.mkdtemp(prefix="edupredict_ingestion_storage_")
atexit.register(shutil.rmtree, TEST_STORAGE_PATH, True)
os.environ["DATABASE_PATH"] = TEST_DATABASE
os.environ["AUTO_SEED_DEMO_DATA"] = "true"
os.environ["SECRET_KEY"] = "phase-five-test-signing-key-not-for-production-use"
os.environ["APP_ENV"] = "testing"
os.environ["HDFS_ENABLED"] = "false"
os.environ["HDFS_LOCAL_DEMO_ENABLED"] = "false"
os.environ["HDFS_LOCAL_DEMO_PATH"] = TEST_STORAGE_PATH

for suffix in ("", "-wal", "-shm"):
    try:
        Path(f"{TEST_DATABASE}{suffix}").unlink()
    except FileNotFoundError:
        pass

from config import Config  # noqa: E402
from main import app  # noqa: E402
import database  # noqa: E402
import ingestion_service  # noqa: E402
from orm import dispose_engines  # noqa: E402
from storage.factory import reset_storage_factory  # noqa: E402


HEADER = (
    "student_id,full_name,email,age,gender,course,semester,previous_score,"
    "current_score,failed_subjects,assignment_completion_rate,"
    "attendance_percentage,lms_login_frequency,average_session_duration,"
    "engagement_score,financial_support,dropout_status,retention_status"
)


def valid_row(student_id="ING-001", email="ing-001@example.invalid", name="Synthetic Student"):
    return (
        f"{student_id},{name},{email},20,female,Computer Science,Semester 2,"
        "78,82,0,91,94,26,38,87,yes,retained,retained"
    )
def xlsx_bytes(*rows, header=HEADER):
    from openpyxl import Workbook

    workbook = Workbook()
    worksheet = workbook.active
    worksheet.title = "Educational Data"
    worksheet.append(header.split(","))
    for row in rows:
        worksheet.append(row.split(","))
    output = io.BytesIO()
    workbook.save(output)
    workbook.close()
    return output.getvalue()





def csv_bytes(*rows, header=HEADER, bom=False):
    content = (header + "\n" + "\n".join(rows) + "\n").encode("utf-8")
    return (b"\xef\xbb\xbf" + content) if bom else content


class TestEducationalDataIngestion(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Config.DATABASE_URL = None
        Config.DATABASE_PATH = TEST_DATABASE
        Config.AUTO_SEED_DEMO_DATA = True
        Config.HDFS_ENABLED = False
        Config.HDFS_LOCAL_DEMO_ENABLED = False
        Config.HDFS_LOCAL_DEMO_PATH = TEST_STORAGE_PATH
        reset_storage_factory()
        dispose_engines()
        for suffix in ("", "-wal", "-shm"):
            try:
                Path(f"{TEST_DATABASE}{suffix}").unlink()
            except FileNotFoundError:
                pass
        database.init_db(seed_demo=True)
        cls.client = app.test_client()
        cls.admin_token = cls._login_once(
            Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD
        )
        cls.analyst_token = cls._login_once(
            Config.DEMO_ANALYST_EMAIL, Config.DEMO_ANALYST_PASSWORD
        )
        cls.student_token = cls._login_once(
            Config.DEMO_STUDENT_EMAIL, Config.DEMO_STUDENT_PASSWORD
        )
        cls.teacher_token = cls._login_once(
            Config.DEMO_TEACHER_EMAIL, Config.DEMO_TEACHER_PASSWORD
        )
        connection = database.get_db_connection()
        try:
            cls.baseline_users = connection.execute("SELECT COUNT(*) FROM users").fetchone()[0]
            cls.baseline_students = connection.execute("SELECT COUNT(*) FROM students").fetchone()[0]
        finally:
            connection.close()

    @classmethod
    def tearDownClass(cls):
        reset_storage_factory()
        dispose_engines()
        for suffix in ("", "-wal", "-shm"):
            try:
                Path(f"{TEST_DATABASE}{suffix}").unlink()
            except FileNotFoundError:
                pass

    def setUp(self):
        connection = database.get_db_connection(enforce_foreign_keys=False)
        try:
            for table in (
                "ingestion_outcome_records",
                "ingestion_lms_activity_records",
                "ingestion_attendance_records",
                "ingestion_academic_records",
                "ingestion_rejected_rows",
                "ingestion_staged_rows",
                "ingestion_jobs",
                "datasets",
            ):
                connection.execute(f"DELETE FROM {table}")
            connection.execute("DELETE FROM students WHERE student_id LIKE 'ING-%' OR student_id LIKE 'FIX-%' OR student_id LIKE 'ROLL-%'")
            connection.execute("DELETE FROM audit_trail WHERE action_type LIKE 'Dataset %'")
            connection.commit()
        finally:
            connection.close()

    @classmethod
    def _login_once(cls, email, password):
        response = cls.client.post(
            "/api/auth/login", json={"email": email, "password": password}
        )
        if response.status_code != 200:
            raise AssertionError(response.get_json())
        return response.get_json()["token"]

    def login(self, email, password):
        response = self.client.post("/api/auth/login", json={"email": email, "password": password})
        self.assertEqual(response.status_code, 200, response.get_json())
        return response.get_json()["token"]

    @staticmethod
    def headers(token):
        return {"Authorization": f"Bearer {token}"}

    def upload(
        self,
        content,
        token=None,
        filename="students.csv",
        content_type="text/csv",
        source_type="csv_upload",
        change_log=None,
    ):
        token = token or self.admin_token
        data = {
            "file": (io.BytesIO(content), filename, content_type),
            "source_type": source_type,
        }
        if change_log is not None:
            data["change_log"] = change_log
        return self.client.post(
            "/api/datasets/validate",
            data=data,
            headers=self.headers(token),
            content_type="multipart/form-data",
        )

    def test_administrator_and_analyst_upload_are_allowed(self):
        admin = self.upload(csv_bytes(valid_row("ING-101", "ing-101@example.invalid")))
        self.assertEqual(admin.status_code, 201, admin.get_json())
        self.setUp()
        analyst = self.upload(
            csv_bytes(valid_row("ING-102", "ing-102@example.invalid")),
            token=self.analyst_token,
        )
        self.assertEqual(analyst.status_code, 201, analyst.get_json())

    def test_xlsx_validation_and_confirmation_use_the_real_workbook_rows(self):
        response = self.upload(
            xlsx_bytes(
                valid_row("ING-XLSX-001", "ing-xlsx-001@example.invalid"),
                valid_row("ING-XLSX-002", "ing-xlsx-002@example.invalid"),
            ),
            filename="students.xlsx",
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        self.assertEqual(response.status_code, 201, response.get_json())
        validation = response.get_json()["data"]
        self.assertEqual(validation["source_type"], "xlsx_upload")
        self.assertEqual(validation["total_rows"], 2)
        self.assertEqual(validation["valid_rows"], 2)
        self.assertEqual(len(validation["preview_rows"]), 2)
        self.assertTrue(
            any(
                entry.get("operation") == "xlsx_worksheet_read"
                for entry in validation["preprocessing_log"]
            )
        )

        confirmed = self.client.post(
            f"/api/ingestion-jobs/{validation['ingestion_job_id']}/confirm",
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(confirmed.status_code, 200, confirmed.get_json())
        self.assertEqual(confirmed.get_json()["data"]["inserted"], 2)
        connection = database.get_db_connection()
        try:
            count = connection.execute(
                "SELECT COUNT(*) FROM students WHERE student_id LIKE 'ING-XLSX-%'"
            ).fetchone()[0]
        finally:
            connection.close()
        self.assertEqual(count, 2)


    def test_unauthenticated_student_and_teacher_uploads_are_rejected(self):
        content = csv_bytes(valid_row())
        unauthenticated = self.client.post(
            "/api/datasets/validate",
            data={"file": (io.BytesIO(content), "students.csv")},
            content_type="multipart/form-data",
        )
        self.assertEqual(unauthenticated.status_code, 401)
        self.assertEqual(self.upload(content, self.student_token).status_code, 403)
        self.assertEqual(self.upload(content, self.teacher_token).status_code, 403)

    def test_invalid_extension_and_content_type_are_rejected(self):
        extension = self.upload(csv_bytes(valid_row()), filename="students.json")
        self.assertEqual(extension.status_code, 400)
        self.assertEqual(extension.get_json()["error"]["code"], "UNSUPPORTED_FILE_TYPE")
        mime = self.upload(csv_bytes(valid_row()), content_type="application/pdf")
        self.assertEqual(mime.status_code, 400)
        self.assertEqual(mime.get_json()["error"]["code"], "UNSUPPORTED_CONTENT_TYPE")

    def test_oversized_upload_is_rejected(self):
        original = Config.MAX_DATASET_UPLOAD_BYTES
        Config.MAX_DATASET_UPLOAD_BYTES = 32
        try:
            response = self.upload(csv_bytes(valid_row()))
        finally:
            Config.MAX_DATASET_UPLOAD_BYTES = original
        self.assertEqual(response.status_code, 413)
        self.assertEqual(response.get_json()["error"]["code"], "FILE_TOO_LARGE")

    def test_empty_and_header_only_csv_are_rejected(self):
        empty = self.upload(b"", filename="empty.csv")
        self.assertEqual(empty.status_code, 400)
        self.assertEqual(empty.get_json()["error"]["code"], "EMPTY_FILE")
        header_only = self.upload((HEADER + "\n").encode())
        self.assertEqual(header_only.status_code, 400)
        self.assertEqual(header_only.get_json()["error"]["code"], "EMPTY_CSV")

    def test_malformed_csv_and_unsupported_encoding_are_rejected(self):
        malformed = self.upload((HEADER + '\nING-1,"unterminated').encode())
        self.assertEqual(malformed.status_code, 400)
        self.assertEqual(malformed.get_json()["error"]["code"], "MALFORMED_CSV")
        encoding = self.upload(b"student_id,full_name,course,semester\n\xff\xfe")
        self.assertEqual(encoding.status_code, 400)
        self.assertEqual(encoding.get_json()["error"]["code"], "UNSUPPORTED_ENCODING")

    def test_missing_required_columns_and_duplicate_headers_are_reported(self):
        missing = self.upload(b"full_name,course,semester\nSynthetic Name,CS,S1\n")
        self.assertEqual(missing.status_code, 422)
        self.assertEqual(missing.get_json()["error"]["code"], "MISSING_REQUIRED_COLUMNS")
        self.assertIn("student_id", missing.get_json()["data"]["missing_required_columns"])
        duplicate = self.upload(
            b"student_id,studentid,full_name,course,semester\nA,B,Name,CS,S1\n"
        )
        self.assertEqual(duplicate.status_code, 422)
        self.assertEqual(duplicate.get_json()["error"]["code"], "DUPLICATE_HEADERS")

    def test_alias_mapping_whitespace_case_bom_and_preview(self):
        fixture = Path("tests/fixtures/synthetic_ingestion_small.csv").read_bytes()
        response = self.upload(b"\xef\xbb\xbf" + fixture)
        self.assertEqual(response.status_code, 201, response.get_json())
        data = response.get_json()["data"]
        mappings = {item["normalized"]: item["canonical"] for item in data["mapped_aliases"]}
        self.assertEqual(mappings["studentid"], "student_id")
        self.assertEqual(mappings["student_name"], "full_name")
        self.assertEqual(data["total_rows"], 4)
        self.assertEqual(data["valid_rows"], 2)
        self.assertEqual(data["invalid_rows"], 2)
        self.assertEqual(data["duplicate_rows"], 1)
        self.assertEqual(len(data["preview_rows"]), 4)
        self.assertEqual(data["preview_rows"][0]["data"]["gender"], "female")

    def test_checksum_and_valid_row_values_are_backend_generated(self):
        content = csv_bytes(valid_row(), bom=True)
        response = self.upload(content)
        data = response.get_json()["data"]
        self.assertEqual(response.status_code, 201)
        self.assertEqual(data["checksum"], hashlib.sha256(content).hexdigest())
        self.assertEqual(data["preview_rows"][0]["data"]["current_score"], 82.0)
        self.assertTrue(data["preview_rows"][0]["valid"])
        self.assertTrue(data["prediction_ready"])

    def test_invalid_percentage_numeric_missing_id_and_target_values(self):
        invalid_percentage = valid_row("ING-201", "ing-201@example.invalid").replace(",94,26,", ",140,26,")
        invalid_numeric = valid_row("ING-202", "ing-202@example.invalid").replace(",78,82,", ",not-a-number,82,")
        missing_id = valid_row("", "missing-id@example.invalid")
        invalid_target = valid_row("ING-203", "ing-203@example.invalid").replace(",retained,retained", ",unknown,retained")
        response = self.upload(
            csv_bytes(
                valid_row("ING-200", "ing-200@example.invalid"),
                invalid_percentage,
                invalid_numeric,
                missing_id,
                invalid_target,
            )
        )
        self.assertEqual(response.status_code, 201)
        data = response.get_json()["data"]
        self.assertEqual(data["valid_rows"], 1)
        self.assertEqual(data["invalid_rows"], 4)
        codes = {code for row in data["rejected_row_preview"] for code in row["error_codes"]}
        self.assertIn("VALUE_OUT_OF_RANGE", codes)
        self.assertIn("INVALID_NUMERIC_VALUE", codes)
        self.assertIn("MISSING_REQUIRED_VALUE", codes)
        self.assertIn("INVALID_CATEGORICAL_VALUE", codes)

    def test_duplicate_row_and_existing_database_conflict_detection(self):
        response = self.upload(
            csv_bytes(
                valid_row("ING-301", "ing-301@example.invalid"),
                valid_row("ING-301", "duplicate@example.invalid"),
                valid_row("ST1001", "", "Existing Synthetic Student"),
            )
        )
        data = response.get_json()["data"]
        self.assertEqual(data["duplicate_rows"], 1)
        self.assertEqual(data["existing_record_conflicts"], 1)
        self.assertEqual(data["valid_rows"], 2)

    def test_exact_repeated_validated_file_is_blocked(self):
        content = csv_bytes(valid_row("ING-401", "ing-401@example.invalid"))
        self.assertEqual(self.upload(content).status_code, 201)
        repeated = self.upload(content)
        self.assertEqual(repeated.status_code, 409)
        self.assertEqual(repeated.get_json()["error"]["code"], "DUPLICATE_DATASET")

    def test_confirm_persists_inserted_updated_and_domain_records(self):
        response = self.upload(
            csv_bytes(
                valid_row("ING-501", "ing-501@example.invalid"),
                valid_row("ST1001", "", "Existing Updated Name"),
            )
        )
        job_id = response.get_json()["data"]["ingestion_job_id"]
        confirm = self.client.post(
            f"/api/ingestion-jobs/{job_id}/confirm", headers=self.headers(self.admin_token)
        )
        self.assertEqual(confirm.status_code, 200, confirm.get_json())
        result = confirm.get_json()["data"]
        self.assertEqual(result["inserted"], 1)
        self.assertEqual(result["updated"], 1)
        self.assertEqual(result["persisted_records"], 2)
        connection = database.get_db_connection()
        try:
            self.assertEqual(connection.execute("SELECT COUNT(*) FROM students WHERE student_id='ING-501'").fetchone()[0], 1)
            for table in (
                "ingestion_academic_records",
                "ingestion_attendance_records",
                "ingestion_lms_activity_records",
                "ingestion_outcome_records",
            ):
                self.assertEqual(connection.execute(f"SELECT COUNT(*) FROM {table} WHERE ingestion_job_id=?", (job_id,)).fetchone()[0], 2)
        finally:
            connection.close()

    def test_double_confirm_returns_conflict(self):
        upload = self.upload(csv_bytes(valid_row("ING-601", "ing-601@example.invalid")))
        job_id = upload.get_json()["data"]["ingestion_job_id"]
        first = self.client.post(f"/api/ingestion-jobs/{job_id}/confirm", headers=self.headers(self.admin_token))
        second = self.client.post(f"/api/ingestion-jobs/{job_id}/confirm", headers=self.headers(self.admin_token))
        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 409)
        self.assertEqual(second.get_json()["error"]["code"], "INGESTION_ALREADY_COMPLETED")

    def test_transaction_failure_rolls_back_all_records_and_marks_job_failed(self):
        upload = self.upload(
            csv_bytes(
                valid_row("ROLL-001", "roll-001@example.invalid"),
                valid_row("ROLL-002", "roll-002@example.invalid"),
            )
        )
        job_id = upload.get_json()["data"]["ingestion_job_id"]
        original = ingestion_service._persist_normalized_row
        calls = {"count": 0}

        def fail_second(*args):
            calls["count"] += 1
            if calls["count"] == 2:
                raise RuntimeError("forced transaction failure")
            return original(*args)

        with patch("ingestion_service._persist_normalized_row", side_effect=fail_second):
            response = self.client.post(
                f"/api/ingestion-jobs/{job_id}/confirm",
                headers=self.headers(self.admin_token),
            )
        self.assertEqual(response.status_code, 500)
        connection = database.get_db_connection()
        try:
            self.assertEqual(connection.execute("SELECT COUNT(*) FROM students WHERE student_id LIKE 'ROLL-%'").fetchone()[0], 0)
            self.assertEqual(connection.execute("SELECT status FROM ingestion_jobs WHERE id=?", (job_id,)).fetchone()[0], "failed")
        finally:
            connection.close()

    def test_rejected_rows_json_and_formula_safe_csv_download(self):
        unsafe = valid_row("ING-701", "ing-701@example.invalid", "=2+2").replace(",94,26,", ",150,26,")
        upload = self.upload(csv_bytes(valid_row("ING-700", "ing-700@example.invalid"), unsafe))
        job_id = upload.get_json()["data"]["ingestion_job_id"]
        rejected = self.client.get(
            f"/api/ingestion-jobs/{job_id}/rejected-rows",
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(rejected.status_code, 200)
        self.assertEqual(len(rejected.get_json()["data"]["rejected_rows"]), 1)
        download = self.client.get(
            f"/api/ingestion-jobs/{job_id}/rejected-rows.csv",
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(download.status_code, 200)
        self.assertIn("'=2+2", download.get_data(as_text=True))
        self.assertIn("attachment", download.headers["Content-Disposition"])

    def test_history_detail_audit_and_existing_data_preservation(self):
        upload = self.upload(csv_bytes(valid_row("ING-801", "ing-801@example.invalid")))
        data = upload.get_json()["data"]
        datasets = self.client.get("/api/datasets", headers=self.headers(self.admin_token))
        jobs = self.client.get("/api/ingestion-jobs", headers=self.headers(self.admin_token))
        detail = self.client.get(
            f"/api/ingestion-jobs/{data['ingestion_job_id']}",
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(datasets.status_code, 200)
        self.assertEqual(jobs.status_code, 200)
        self.assertEqual(detail.status_code, 200)
        self.assertTrue(detail.get_json()["data"]["validation_summary"]["preview_rows"])
        connection = database.get_db_connection()
        try:
            self.assertEqual(connection.execute("SELECT COUNT(*) FROM users").fetchone()[0], self.baseline_users)
            self.assertEqual(connection.execute("SELECT COUNT(*) FROM students").fetchone()[0], self.baseline_students)
            audit_count = connection.execute(
                "SELECT COUNT(*) FROM audit_trail WHERE action_type='Dataset Validated'"
            ).fetchone()[0]
            self.assertGreaterEqual(audit_count, 1)
        finally:
            connection.close()

    def test_real_source_uploader_preprocessing_and_version_metadata(self):
        first = self.upload(
            csv_bytes(valid_row("ING-901", "ing-901@example.invalid")),
            filename="semester-risk.csv",
            source_type="lms_csv_export",
            change_log="Initial LMS export",
        )
        self.assertEqual(first.status_code, 201, first.get_json())
        first_data = first.get_json()["data"]
        self.assertEqual(first_data["source_type"], "lms_csv_export")
        self.assertEqual(first_data["source_label"], "LMS CSV Export")
        self.assertEqual(first_data["version_number"], 1)
        self.assertIsNone(first_data["previous_dataset_id"])
        self.assertEqual(first_data["uploaded_by"]["email"], Config.DEMO_ADMIN_EMAIL)
        operations = {item["operation"] for item in first_data["preprocessing_log"]}
        self.assertIn("numeric_parsing", operations)
        self.assertIn("optional_missing_to_null", operations)

        second = self.upload(
            csv_bytes(valid_row("ING-902", "ing-902@example.invalid")),
            filename="semester-risk.csv",
            source_type="api_csv",
            change_log="Added the next verified learner record",
        )
        self.assertEqual(second.status_code, 201, second.get_json())
        second_data = second.get_json()["data"]
        self.assertEqual(second_data["version_number"], 2)
        self.assertEqual(second_data["previous_dataset_id"], first_data["dataset_id"])

        history = self.client.get(
            "/api/datasets?search=semester-risk&source_type=api_csv",
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(history.status_code, 200, history.get_json())
        records = history.get_json()["data"]["datasets"]
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]["version_label"], "v2")
        self.assertEqual(records[0]["uploaded_by"]["email"], Config.DEMO_ADMIN_EMAIL)
        self.assertEqual(records[0]["change_log"], "Added the next verified learner record")

    def test_batch_validation_reports_each_real_file_and_rejects_bad_source(self):
        response = self.client.post(
            "/api/datasets/validate-batch",
            data={
                "files": [
                    (io.BytesIO(csv_bytes(valid_row("ING-910", "ing-910@example.invalid"))), "valid.csv", "text/csv"),
                    (io.BytesIO(b"not csv"), "invalid.txt", "text/plain"),
                ],
                "source_type": "api_csv",
                "change_log": "External API batch",
            },
            headers=self.headers(self.admin_token),
            content_type="multipart/form-data",
        )
        self.assertEqual(response.status_code, 207, response.get_json())
        data = response.get_json()["data"]
        self.assertEqual((data["succeeded"], data["failed"]), (1, 1))
        self.assertTrue(data["results"][0]["success"])
        self.assertEqual(data["results"][0]["data"]["source_type"], "api_csv")
        self.assertFalse(data["results"][1]["success"])
        self.assertEqual(data["results"][1]["error"]["code"], "UNSUPPORTED_FILE_TYPE")

        bad_source = self.upload(
            csv_bytes(valid_row("ING-911", "ing-911@example.invalid")),
            source_type="invented_source",
        )
        self.assertEqual(bad_source.status_code, 400)
        self.assertEqual(bad_source.get_json()["error"]["code"], "INVALID_SOURCE_TYPE")

    def test_validated_job_produces_persisted_dashboard_notification_event(self):
        upload = self.upload(
            csv_bytes(valid_row("ING-920", "ing-920@example.invalid")),
            filename="notification-evidence.csv",
        )
        self.assertEqual(upload.status_code, 201, upload.get_json())
        job_id = upload.get_json()["data"]["ingestion_job_id"]
        events = self.client.get(
            "/api/dashboard/events?after=2000-01-01T00:00:00Z&limit=100",
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(events.status_code, 200, events.get_json())
        matching = [
            event for event in events.get_json()["data"]["events"]
            if event["id"] == f"ingestion:{job_id}:validated"
        ]
        self.assertEqual(len(matching), 1)
        self.assertIn("notification-evidence.csv", matching[0]["message"])
        self.assertEqual(matching[0]["severity"], "success")


if __name__ == "__main__":
    unittest.main()
