import atexit
import io
import json
import os
import shutil
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


TEST_ROOT = Path(tempfile.mkdtemp(prefix="edupredict-mapreduce-test-"))
atexit.register(shutil.rmtree, TEST_ROOT, True)
os.environ["DATABASE_PATH"] = str(TEST_ROOT / "mapreduce.db")
os.environ["DATABASE_URL"] = ""
os.environ["APP_ENV"] = "testing"
os.environ["AUTO_SEED_DEMO_DATA"] = "true"
os.environ["SECRET_KEY"] = "phase-seven-test-signing-key-not-for-production"
os.environ["HDFS_ENABLED"] = "false"
os.environ["HDFS_LOCAL_DEMO_ENABLED"] = "true"
os.environ["HDFS_LOCAL_DEMO_PATH"] = str(TEST_ROOT / "local-storage")
os.environ["HADOOP_MAPREDUCE_ENABLED"] = "false"
os.environ["MAPREDUCE_LOCAL_SIMULATION_ENABLED"] = "true"

from config import Config  # noqa: E402
import database  # noqa: E402
from main import app  # noqa: E402
from mapreduce.engagement_mapper import map_record, run_mapper_stream  # noqa: E402
from mapreduce.engagement_reducer import aggregate_student, run_reducer_stream  # noqa: E402
from mapreduce.service import (  # noqa: E402
    MapReduceServiceError,
    MapReduceSettings,
    build_hadoop_command,
)
from models import Dataset  # noqa: E402
from orm import dispose_engines, session_scope  # noqa: E402
from storage.factory import initialize_storage, reset_storage_factory  # noqa: E402


HEADER = (
    "student_id,attendance_percentage,assignment_completion_rate,"
    "lms_login_frequency,average_session_duration,engagement_score,"
    "failed_subjects,current_score"
)
VALIDATED_CSV = (
    HEADER + "\n"
    "MR-001,90,80,10,30,70,1,85\n"
    "MR-001,70,60,20,50,50,2,65\n"
    "MR-002,100,100,5,10,90,0,95\n"
).encode("utf-8")


class TestStandaloneMapReduceScripts(unittest.TestCase):
    def test_mapper_is_deterministic_for_csv_and_json(self):
        csv_input = HEADER + "\nMR-001,90,80,10,30,70,1,85\n"
        first_out, first_err = io.StringIO(), io.StringIO()
        second_out, second_err = io.StringIO(), io.StringIO()
        first = run_mapper_stream(io.StringIO(csv_input), first_out, first_err)
        second = run_mapper_stream(io.StringIO(csv_input), second_out, second_err)
        self.assertEqual(first_out.getvalue(), second_out.getvalue())
        self.assertEqual(first, {"emitted": 1, "rejected": 0})
        self.assertEqual(first_err.getvalue(), "")

        record = {
            "student_id": "MR-JSON",
            "attendance_percentage": 91,
            "assignment_completion_rate": 82,
            "lms_login_frequency": 12,
            "average_session_duration": 27,
            "engagement_score": 76,
            "failed_subjects": 1,
            "current_score": 84,
        }
        json_out, json_err = io.StringIO(), io.StringIO()
        stats = run_mapper_stream(
            io.StringIO(json.dumps(record) + "\n"), json_out, json_err
        )
        self.assertEqual(stats["emitted"], 1)
        self.assertTrue(json_out.getvalue().startswith("MR-JSON\t{"))

    def test_mapper_rejects_malformed_missing_and_out_of_range_records(self):
        content = (
            HEADER + "\n"
            "MR-BAD,not-a-number,80,10,30,70,1,85\n"
            ",90,80,10,30,70,1,85\n"
            "MR-RANGE,101,80,10,30,70,1,85\n"
            "{bad json}\n"
        )
        output, errors = io.StringIO(), io.StringIO()
        stats = run_mapper_stream(io.StringIO(content), output, errors)
        self.assertEqual(stats, {"emitted": 0, "rejected": 4})
        self.assertIn("INVALID_NUMERIC", errors.getvalue())
        self.assertIn("MISSING_STUDENT_ID", errors.getvalue())
        self.assertIn("OUT_OF_RANGE", errors.getvalue())
        self.assertIn("MALFORMED_JSON", errors.getvalue())

    def test_reducer_aggregates_multiple_student_records_deterministically(self):
        mapped, mapper_errors = io.StringIO(), io.StringIO()
        run_mapper_stream(
            io.StringIO(VALIDATED_CSV.decode()), mapped, mapper_errors
        )
        sorted_lines = sorted(mapped.getvalue().splitlines())
        output, errors = io.StringIO(), io.StringIO()
        stats = run_reducer_stream(
            io.StringIO("\n".join(sorted_lines) + "\n"), output, errors
        )
        self.assertEqual(stats, {"emitted": 2, "rejected": 0})
        rows = [json.loads(line) for line in output.getvalue().splitlines()]
        self.assertEqual([row["student_id"] for row in rows], ["MR-001", "MR-002"])
        first = rows[0]
        self.assertEqual(first["record_count"], 2)
        self.assertEqual(first["average_attendance"], 80.0)
        self.assertEqual(first["average_assignment_completion"], 70.0)
        self.assertEqual(first["lms_activity_total"], 30.0)
        self.assertEqual(first["average_session_duration"], 40.0)
        self.assertEqual(first["average_engagement"], 60.0)
        self.assertEqual(first["failed_subjects_total"], 3)
        self.assertEqual(first["failed_subjects_max"], 2)
        self.assertEqual(first["average_current_score"], 75.0)

    def test_reducer_reports_malformed_intermediate_records(self):
        output, errors = io.StringIO(), io.StringIO()
        stats = run_reducer_stream(
            io.StringIO("bad record\n"), output, errors
        )
        self.assertEqual(stats, {"emitted": 0, "rejected": 1})
        self.assertIn("INVALID_INTERMEDIATE_RECORD", errors.getvalue())

    def test_hadoop_command_is_argv_and_rejects_injection(self):
        package = Path(__file__).resolve().parent / "mapreduce"
        settings = MapReduceSettings(
            hadoop_enabled=True,
            hadoop_executable="hadoop",
            streaming_jar="C:/hadoop/share/hadoop/tools/lib/hadoop-streaming.jar",
            streaming_python="python3",
            output_base_path="/edupredict/processed/mapreduce",
            local_simulation_enabled=True,
            timeout_seconds=30,
            preview_rows=20,
            max_log_chars=12000,
        )
        command = build_hadoop_command(
            settings=settings,
            job_id="mr-20260714-abcdef123456",
            input_path="/edupredict/validated/2/validated.csv",
            output_path="/edupredict/processed/mapreduce/mr-20260714-abcdef123456",
            mapper_path=package / "engagement_mapper.py",
            reducer_path=package / "engagement_reducer.py",
        )
        self.assertIsInstance(command, list)
        self.assertEqual(command[:2], ["hadoop", "jar"])
        self.assertIn("-mapper", command)
        self.assertNotIn("shell=True", command)

        unsafe = MapReduceSettings(**{
            **settings.__dict__, "streaming_python": "python3;rm"
        })
        with self.assertRaises(MapReduceServiceError):
            build_hadoop_command(
                settings=unsafe,
                job_id="mr-20260714-abcdef123456",
                input_path="/edupredict/validated/2/validated.csv",
                output_path="/edupredict/processed/mapreduce/safe",
                mapper_path=package / "engagement_mapper.py",
                reducer_path=package / "engagement_reducer.py",
            )


class TestMapReduceApiLifecycle(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.original = {
            name: getattr(Config, name)
            for name in (
                "DATABASE_URL",
                "DATABASE_PATH",
                "HDFS_ENABLED",
                "HDFS_LOCAL_DEMO_ENABLED",
                "HDFS_LOCAL_DEMO_PATH",
                "HDFS_HEALTH_CACHE_SECONDS",
                "HADOOP_MAPREDUCE_ENABLED",
                "HADOOP_EXECUTABLE",
                "HADOOP_STREAMING_JAR",
                "HADOOP_STREAMING_PYTHON",
                "HADOOP_MAPREDUCE_BASE_PATH",
                "MAPREDUCE_LOCAL_SIMULATION_ENABLED",
                "MAPREDUCE_TIMEOUT_SECONDS",
                "MAPREDUCE_OUTPUT_PREVIEW_ROWS",
                "MAPREDUCE_MAX_LOG_CHARS",
            )
        }
        Config.DATABASE_URL = None
        Config.DATABASE_PATH = str(TEST_ROOT / "mapreduce.db")
        Config.HDFS_ENABLED = False
        Config.HDFS_LOCAL_DEMO_ENABLED = True
        Config.HDFS_LOCAL_DEMO_PATH = str(TEST_ROOT / "local-storage")
        Config.HDFS_HEALTH_CACHE_SECONDS = 0
        Config.HADOOP_MAPREDUCE_ENABLED = False
        Config.HADOOP_EXECUTABLE = "hadoop-missing-for-test"
        Config.HADOOP_STREAMING_JAR = ""
        Config.HADOOP_STREAMING_PYTHON = "python3"
        Config.HADOOP_MAPREDUCE_BASE_PATH = "/edupredict/processed/mapreduce"
        Config.MAPREDUCE_LOCAL_SIMULATION_ENABLED = True
        Config.MAPREDUCE_TIMEOUT_SECONDS = 30
        Config.MAPREDUCE_OUTPUT_PREVIEW_ROWS = 20
        Config.MAPREDUCE_MAX_LOG_CHARS = 12000
        dispose_engines()
        reset_storage_factory()
        for suffix in ("", "-wal", "-shm"):
            Path(f"{Config.DATABASE_PATH}{suffix}").unlink(missing_ok=True)
        database.init_db(seed_demo=True)
        initialize_storage()
        cls.client = app.test_client()
        cls.admin_token = cls._login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        cls.analyst_token = cls._login(Config.DEMO_ANALYST_EMAIL, Config.DEMO_ANALYST_PASSWORD)
        cls.student_token = cls._login(Config.DEMO_STUDENT_EMAIL, Config.DEMO_STUDENT_PASSWORD)
        cls.dataset_id = cls._create_dataset()

    @classmethod
    def tearDownClass(cls):
        dispose_engines()
        reset_storage_factory()
        for name, value in cls.original.items():
            setattr(Config, name, value)

    @classmethod
    def _login(cls, email, password):
        response = cls.client.post("/api/auth/login", json={"email": email, "password": password})
        if response.status_code != 200:
            raise AssertionError(response.get_json())
        return response.get_json()["token"]

    @staticmethod
    def headers(token):
        return {"Authorization": f"Bearer {token}"}

    @classmethod
    def _create_dataset(cls):
        from storage.factory import get_storage

        storage = get_storage()
        path = storage.paths.join("validated", "phase7-test", "validated.csv")
        upload = storage.upload_bytes(VALIDATED_CSV, path)
        connection = database.get_db_connection()
        try:
            admin_id = connection.execute(
                "SELECT id FROM users WHERE email = ?", (Config.DEMO_ADMIN_EMAIL,)
            ).fetchone()[0]
        finally:
            connection.close()
        with session_scope() as session:
            dataset = Dataset(
                name="phase7_synthetic_validated",
                version="1",
                source_type="csv",
                storage_uri=path,
                checksum=upload["checksum"],
                original_filename="phase7_synthetic_validated.csv",
                safe_filename="phase7_synthetic_validated.csv",
                file_size_bytes=len(VALIDATED_CSV),
                row_count=3,
                total_rows=3,
                valid_rows=3,
                invalid_rows=0,
                status="completed",
                created_by_user_id=admin_id,
                storage_backend="local_demo",
                storage_status="local_demo",
                validated_storage_path=path,
                validated_checksum=upload["checksum"],
                stored_size_bytes=len(VALIDATED_CSV),
                integrity_status="verified",
            )
            session.add(dataset)
            session.flush()
            dataset_id = dataset.id
        return dataset_id

    def test_status_and_backend_rbac(self):
        admin = self.client.get(
            "/api/mapreduce/status", headers=self.headers(self.admin_token)
        )
        analyst = self.client.get(
            "/api/mapreduce/status", headers=self.headers(self.analyst_token)
        )
        student = self.client.get(
            "/api/mapreduce/status", headers=self.headers(self.student_token)
        )
        self.assertEqual(admin.status_code, 200, admin.get_json())
        self.assertEqual(analyst.status_code, 200, analyst.get_json())
        self.assertEqual(student.status_code, 403, student.get_json())
        runtime = admin.get_json()["data"]["status"]
        self.assertEqual(runtime["effective_mode"], "local_simulation")
        self.assertEqual(runtime["display_name"], "Local MapReduce Simulation")
        self.assertFalse(runtime["hadoop_ready"])
        self.assertIn("create", runtime["permissions"]["administrator"])
        self.assertIn("inspect", runtime["permissions"]["analyst"])
        self.assertEqual(runtime["permissions"]["teacher"], [])
        self.assertEqual(runtime["job_configuration"]["mapper_script"], "engagement_mapper.py")

    def test_local_simulation_job_lifecycle_output_and_retry(self):
        create = self.client.post(
            "/api/mapreduce/jobs",
            json={"dataset_id": self.dataset_id, "mode": "local_simulation"},
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(create.status_code, 201, create.get_json())
        job = create.get_json()["data"]
        self.assertEqual(job["status"], "completed")
        self.assertEqual(job["execution_mode"], "local_simulation")
        self.assertEqual(job["backend_label"], "Local MapReduce Simulation")
        self.assertTrue(job["verified_execution"])
        self.assertEqual(job["input_record_count"], 3)
        self.assertEqual(job["output_record_count"], 2)
        self.assertEqual(job["malformed_record_count"], 0)
        self.assertFalse(job["result_summary"]["distributed"])
        self.assertEqual(job["dataset"]["id"], self.dataset_id)
        self.assertEqual(job["dataset"]["source_type"], "csv")
        self.assertEqual(job["monitoring"]["progress_percent"], 100.0)
        self.assertEqual(job["monitoring"]["source"], "verified_job_result")
        self.assertEqual(job["execution_configuration"]["mapper_script"], "engagement_mapper.py")
        self.assertIsNone(job["corrective_action"])

        detail = self.client.get(
            f"/api/mapreduce/jobs/{job['job_id']}",
            headers=self.headers(self.analyst_token),
        )
        output = self.client.get(
            f"/api/mapreduce/jobs/{job['job_id']}/output",
            headers=self.headers(self.analyst_token),
        )
        self.assertEqual(detail.status_code, 200, detail.get_json())
        self.assertEqual(output.status_code, 200, output.get_json())
        output_data = output.get_json()["data"]
        self.assertEqual(output_data["record_count"], 2)
        self.assertEqual(
            [row["student_id"] for row in output_data["preview"]],
            ["MR-001", "MR-002"],
        )
        self.assertTrue(all(path["path"].startswith("/edupredict/processed/mapreduce/") for path in output_data["files"]))

        retry = self.client.post(
            f"/api/mapreduce/jobs/{job['job_id']}/retry",
            headers=self.headers(self.analyst_token),
        )
        self.assertEqual(retry.status_code, 201, retry.get_json())
        retried = retry.get_json()["data"]
        self.assertEqual(retried["status"], "completed")
        self.assertEqual(retried["attempt_number"], 2)
        self.assertEqual(retried["retry_of_job_id"], job["job_id"])

        connection = database.get_db_connection()
        try:
            events = connection.execute(
                "SELECT action_type, event_status, job_id, metadata_json "
                "FROM audit_trail WHERE job_id IN (?, ?) ORDER BY id",
                (job["job_id"], retried["job_id"]),
            ).fetchall()
        finally:
            connection.close()
        lifecycle = {(row["action_type"], row["event_status"]) for row in events}
        self.assertIn(("MapReduce Job Queued", "queued"), lifecycle)
        self.assertIn(("MapReduce Job Started", "running"), lifecycle)
        self.assertIn(("MapReduce Job Completed", "completed"), lifecycle)
        self.assertTrue(all(row["job_id"] for row in events))


    def test_failure_is_persisted_and_never_reported_completed(self):
        with patch(
            "mapreduce.service.run_reducer_stream",
            side_effect=RuntimeError("private reducer detail"),
        ):
            response = self.client.post(
                "/api/mapreduce/jobs",
                json={"dataset_id": self.dataset_id, "mode": "local_simulation"},
                headers=self.headers(self.admin_token),
            )
        self.assertEqual(response.status_code, 201, response.get_json())
        job = response.get_json()["data"]
        self.assertEqual(job["status"], "failed")
        self.assertFalse(job["verified_execution"])
        self.assertNotIn("private reducer detail", json.dumps(job))
        self.assertEqual(job["output_record_count"], 0)

    def test_explicit_hadoop_mode_returns_unavailable_not_fake_success(self):
        Config.HADOOP_MAPREDUCE_ENABLED = True
        try:
            response = self.client.post(
                "/api/mapreduce/jobs",
                json={"dataset_id": self.dataset_id, "mode": "hadoop"},
                headers=self.headers(self.admin_token),
            )
        finally:
            Config.HADOOP_MAPREDUCE_ENABLED = False
        self.assertEqual(response.status_code, 503, response.get_json())
        self.assertFalse(response.get_json()["success"])
        self.assertEqual(
            response.get_json()["error"]["code"], "HADOOP_STREAMING_UNAVAILABLE"
        )

    def test_legacy_routes_are_retired_and_test_files_are_isolated(self):
        retired = self.client.post(
            "/api/hadoop/jobs/submit",
            json={"name": "fake"},
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(retired.status_code, 410, retired.get_json())
        self.assertTrue(Path(Config.DATABASE_PATH).resolve().is_relative_to(TEST_ROOT.resolve()))
        self.assertTrue(Path(Config.HDFS_LOCAL_DEMO_PATH).resolve().is_relative_to(TEST_ROOT.resolve()))


if __name__ == "__main__":
    unittest.main()

