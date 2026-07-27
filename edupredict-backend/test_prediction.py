import atexit
import json
import os
import shutil
import tempfile
import unittest
import time
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import select


TEST_ROOT = Path(tempfile.mkdtemp(prefix="edupredict-prediction-test-"))
atexit.register(shutil.rmtree, TEST_ROOT, True)
os.environ["DATABASE_PATH"] = str(TEST_ROOT / "prediction.db")
os.environ["DATABASE_URL"] = ""
os.environ["APP_ENV"] = "testing"
os.environ["AUTO_SEED_DEMO_DATA"] = "true"
os.environ["SECRET_KEY"] = "phase-nine-test-signing-key-not-for-production"
os.environ["HDFS_ENABLED"] = "false"
os.environ["HDFS_LOCAL_DEMO_ENABLED"] = "true"
os.environ["HDFS_LOCAL_DEMO_PATH"] = str(TEST_ROOT / "storage")

from config import Config  # noqa: E402
import database  # noqa: E402
from main import app  # noqa: E402
from ml_training import service as training_service  # noqa: E402
from models import (  # noqa: E402
    Dataset,
    IngestionJob,
    ModelVersion,
    Prediction,
    RiskAlert,
    StagedIngestionRow,
    Student,
)
from orm import dispose_engines, session_scope  # noqa: E402
from prediction import service  # noqa: E402
from storage.factory import initialize_storage, reset_storage_factory  # noqa: E402


def rows(count=48):
    output = []
    for index in range(count):
        at_risk = index % 4 == 0
        output.append({
            "student_id": f"P9-{index:04d}",
            "age": 18 + index % 7,
            "gender": "male" if index % 2 else "female",
            "course": ["Computer Science", "Business", "Engineering"][index % 3],
            "semester": f"Semester {index % 6 + 1}",
            "previous_score": 42 + index % 12 if at_risk else 74 + index % 18,
            "current_score": 38 + index % 14 if at_risk else 77 + index % 18,
            "failed_subjects": 3 if at_risk else 0,
            "assignment_completion_rate": 45 + index % 12 if at_risk else 86 + index % 12,
            "attendance_percentage": 48 + index % 13 if at_risk else 86 + index % 12,
            "lms_login_frequency": 2 + index % 3 if at_risk else 18 + index % 8,
            "average_session_duration": 7 + index % 5 if at_risk else 32 + index % 15,
            "engagement_score": 30 + index % 14 if at_risk else 80 + index % 15,
            "financial_support": False if at_risk else True,
            "dropout_status": "dropped_out" if at_risk else "retained",
            "retention_status": "not_retained" if at_risk else "retained",
        })
    return output


class TestGenuinePredictionsAndAlerts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.original = {name: getattr(Config, name) for name in (
            "DATABASE_URL", "DATABASE_PATH", "HDFS_ENABLED", "HDFS_LOCAL_DEMO_ENABLED",
            "HDFS_LOCAL_DEMO_PATH", "HDFS_HEALTH_CACHE_SECONDS", "ML_TRAINING_N_ESTIMATORS",
            "PREDICTION_MEDIUM_RISK_THRESHOLD", "PREDICTION_HIGH_RISK_THRESHOLD",
            "PREDICTION_ALERT_THRESHOLD", "PREDICTION_ALERT_SUPPRESSION_HOURS",
        )}
        Config.DATABASE_URL = None
        Config.DATABASE_PATH = str(TEST_ROOT / "prediction.db")
        Config.HDFS_ENABLED = False
        Config.HDFS_LOCAL_DEMO_ENABLED = True
        Config.HDFS_LOCAL_DEMO_PATH = str(TEST_ROOT / "storage")
        Config.HDFS_HEALTH_CACHE_SECONDS = 0
        Config.ML_TRAINING_N_ESTIMATORS = 40
        Config.PREDICTION_MEDIUM_RISK_THRESHOLD = 0.35
        Config.PREDICTION_HIGH_RISK_THRESHOLD = 0.65
        Config.PREDICTION_ALERT_THRESHOLD = 0.65
        Config.PREDICTION_ALERT_SUPPRESSION_HOURS = 24
        dispose_engines(); reset_storage_factory()
        for suffix in ("", "-wal", "-shm"):
            Path(f"{Config.DATABASE_PATH}{suffix}").unlink(missing_ok=True)
        database.init_db(seed_demo=True)
        initialize_storage()
        cls.client = app.test_client()
        cls.admin_token = cls.login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        cls.analyst_token = cls.login(Config.DEMO_ANALYST_EMAIL, Config.DEMO_ANALYST_PASSWORD)
        cls.teacher_token = cls.login(Config.DEMO_TEACHER_EMAIL, Config.DEMO_TEACHER_PASSWORD)
        cls.student_token = cls.login(Config.DEMO_STUDENT_EMAIL, Config.DEMO_STUDENT_PASSWORD)
        cls.admin = database.get_user_by_email(Config.DEMO_ADMIN_EMAIL)
        cls.dataset_rows = rows()
        with session_scope() as session:
            for item in cls.dataset_rows:
                session.add(Student(
                    student_id=item["student_id"], name=f"Synthetic {item['student_id']}",
                    email=f"{item['student_id'].lower()}@example.invalid", department=item["course"],
                    semester=item["semester"], status="Active",
                ))
            dataset = Dataset(
                name="Synthetic Phase 9 Dataset", version="p9-test-v1", source_type="csv",
                storage_uri="database://phase9-test", checksum="c" * 64,
                validated_checksum="d" * 64, total_rows=len(cls.dataset_rows),
                valid_rows=len(cls.dataset_rows), row_count=len(cls.dataset_rows), status="completed",
                created_by_user_id=cls.admin["id"], completed_at=datetime.now(timezone.utc).replace(tzinfo=None),
            )
            session.add(dataset); session.flush(); cls.dataset_id = dataset.id
            job = IngestionJob(
                job_key="p9-ingestion-job", dataset_id=dataset.id,
                requested_by_user_id=cls.admin["id"], source_uri="upload://phase9.csv",
                source_type="csv", status="completed", rows_received=len(cls.dataset_rows),
                rows_accepted=len(cls.dataset_rows), completed_at=datetime.now(timezone.utc).replace(tzinfo=None),
            )
            session.add(job); session.flush()
            for number, item in enumerate(cls.dataset_rows, 2):
                session.add(StagedIngestionRow(
                    ingestion_job_id=job.id, row_number=number, student_id=item["student_id"],
                    normalized_data_json=json.dumps(item),
                ))
        trained = cls.client.post(
            "/api/ml-training/jobs", json={"dataset_id": cls.dataset_id, "target": "dropout_status"},
            headers=cls.headers(cls.admin_token),
        )
        if trained.status_code != 202:
            raise AssertionError(trained.get_json())
        job_key = trained.get_json()["data"]["job_key"]
        deadline = time.time() + 30
        while time.time() < deadline:
            current = cls.client.get(
                f"/api/ml-training/jobs/{job_key}",
                headers=cls.headers(cls.admin_token),
            )
            if current.status_code != 200:
                raise AssertionError(current.get_json())
            job = current.get_json()["data"]
            if job["status"] == "completed":
                break
            if job["status"] == "failed":
                raise AssertionError(job)
            time.sleep(0.03)
        cls.model_version = next(
            model["version"] for model in training_service.list_models()
            if model["evidence_status"] == "verified"
        )
        activated = cls.client.post(
            f"/api/ml-training/models/{cls.model_version}/activate", headers=cls.headers(cls.admin_token)
        )
        if activated.status_code != 200:
            raise AssertionError(activated.get_json())

    @classmethod
    def tearDownClass(cls):
        dispose_engines(); reset_storage_factory()
        for name, value in cls.original.items():
            setattr(Config, name, value)

    def setUp(self):
        with session_scope() as session:
            session.query(RiskAlert).delete()
            session.query(Prediction).delete()
            for model in session.query(ModelVersion):
                model.is_active = model.version_id == self.model_version

    @classmethod
    def login(cls, email, password):
        response = cls.client.post("/api/auth/login", json={"email": email, "password": password})
        if response.status_code != 200:
            raise AssertionError(response.get_json())
        return response.get_json()["token"]

    @staticmethod
    def headers(token):
        return {"Authorization": f"Bearer {token}"}

    def payload(self, index=0, student_id=None):
        row = self.dataset_rows[index]
        return {
            "student_id": student_id or row["student_id"],
            "features": {feature: row.get(feature) for feature in training_service.FEATURES},
        }

    def test_active_model_required_and_schema_validation(self):
        with session_scope() as session:
            session.query(ModelVersion).update({ModelVersion.is_active: False})
        unavailable = self.client.post("/api/predict/single", json=self.payload(), headers=self.headers(self.admin_token))
        self.assertEqual(unavailable.status_code, 409)
        self.assertEqual(unavailable.get_json()["error"]["code"], "ACTIVE_MODEL_NOT_AVAILABLE")
        with session_scope() as session:
            session.query(ModelVersion).filter(ModelVersion.version_id == self.model_version).update({ModelVersion.is_active: True})
        invalid = self.payload(); invalid["features"].pop("attendance_percentage"); invalid["features"]["made_up"] = 4
        response = self.client.post("/api/predict/single", json=invalid, headers=self.headers(self.admin_token))
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.get_json()["error"]["details"]["missing_fields"], ["attendance_percentage"])

    def test_student_options_ignore_unrelated_legacy_profile_timestamp(self):
        connection = database.get_db_connection()
        try:
            connection.execute(
                "UPDATE students SET enrollment_date = ? WHERE student_id = ?",
                ("2026-07-03 22:28:06", self.dataset_rows[0]["student_id"]),
            )
            connection.commit()
        finally:
            connection.close()

        try:
            response = self.client.get(
                "/api/predictions/students", headers=self.headers(self.admin_token)
            )
            self.assertEqual(response.status_code, 200, response.get_json())
            options = response.get_json()["data"]["students"]
            self.assertTrue(
                any(item["student_id"] == self.dataset_rows[0]["student_id"] for item in options)
            )
        finally:
            connection = database.get_db_connection()
            try:
                connection.execute(
                    "UPDATE students SET enrollment_date = NULL WHERE student_id = ?",
                    (self.dataset_rows[0]["student_id"],),
                )
                connection.commit()
            finally:
                connection.close()

    def test_student_options_use_real_persisted_profile_without_fake_values(self):
        response = self.client.get(
            "/api/predictions/students", headers=self.headers(self.student_token)
        )
        self.assertEqual(response.status_code, 200, response.get_json())
        option = response.get_json()["data"]["students"][0]
        self.assertEqual(option["student_id"], "ST1001")
        self.assertTrue(option["prediction_ready"])
        self.assertEqual(option["feature_source"], "persisted_student_profile")
        self.assertEqual(option["features"]["age"], 20)
        self.assertEqual(option["features"]["attendance_percentage"], 85)
        self.assertIsNone(option["features"]["previous_score"])
        self.assertIn("previous_score", option["missing_fields"])


    def test_valid_probability_prediction_persistence_and_traceability(self):
        response = self.client.post("/api/predict/single", json=self.payload(0), headers=self.headers(self.admin_token))
        self.assertEqual(response.status_code, 201, response.get_json())
        result = response.get_json()["data"]
        self.assertEqual(result["model_version"], self.model_version)
        self.assertAlmostEqual(result["dropout_probability"] + result["retention_probability"], 1.0)
        self.assertAlmostEqual(result["risk_score"], result["dropout_probability"] * 100, places=2)
        self.assertIn(result["risk_level"], {"Low", "Medium", "High"})
        self.assertFalse(result["explanation"]["causal_claim"])
        self.assertIn("decision-support", result["disclaimer"])
        with session_scope() as session:
            persisted = session.scalar(select(Prediction))
            self.assertEqual(persisted.model_version_id, service._active_model()[0]["id"])

    def test_configurable_thresholds_batch_history_and_export(self):
        self.assertEqual(service.risk_level(0.1), "Low")
        self.assertEqual(service.risk_level(0.5), "Medium")
        self.assertEqual(service.risk_level(0.9), "High")
        response = self.client.post("/api/predictions/batch", json={"dataset_id": self.dataset_id}, headers=self.headers(self.analyst_token))
        self.assertEqual(response.status_code, 201, response.get_json())
        data = response.get_json()["data"]
        self.assertEqual(data["total"], len(self.dataset_rows))
        self.assertEqual(sum(data["risk_distribution"].values()), len(self.dataset_rows))
        history = self.client.get("/api/predictions/history", headers=self.headers(self.admin_token))
        self.assertEqual(len(history.get_json()["data"]["predictions"]), len(self.dataset_rows))
        exported = self.client.get("/api/predictions/export.csv", headers=self.headers(self.admin_token))
        self.assertEqual(exported.status_code, 200)
        self.assertTrue(exported.data.startswith(b"\xef\xbb\xbf"))
        self.assertIn(b"model_version", exported.data)

    def test_duplicate_alert_suppression_read_and_resolution(self):
        old_threshold = Config.PREDICTION_ALERT_THRESHOLD
        Config.PREDICTION_ALERT_THRESHOLD = 0.0
        try:
            first = self.client.post("/api/predict/single", json=self.payload(0), headers=self.headers(self.admin_token))
            second = self.client.post("/api/predict/single", json=self.payload(0), headers=self.headers(self.admin_token))
        finally:
            Config.PREDICTION_ALERT_THRESHOLD = old_threshold
        self.assertEqual(first.status_code, 201); self.assertEqual(second.status_code, 201)
        alerts = self.client.get("/api/risk-alerts", headers=self.headers(self.admin_token)).get_json()["data"]["alerts"]
        self.assertEqual(len(alerts), 1)
        alert_id = alerts[0]["id"]
        marked = self.client.post(f"/api/risk-alerts/{alert_id}/read", headers=self.headers(self.admin_token))
        self.assertEqual(marked.status_code, 200); self.assertFalse(marked.get_json()["data"]["unread"])
        resolved = self.client.post(f"/api/risk-alerts/{alert_id}/resolve", json={"resolution_note": "Reviewed with the academic support team."}, headers=self.headers(self.admin_token))
        self.assertEqual(resolved.status_code, 200); self.assertEqual(resolved.get_json()["data"]["status"], "resolved")

    def test_role_restrictions_student_isolation_and_model_version_history(self):
        batch = self.client.post("/api/predictions/batch", json={"dataset_id": self.dataset_id}, headers=self.headers(self.student_token))
        self.assertEqual(batch.status_code, 403)
        other = self.client.post("/api/predict/single", json=self.payload(0), headers=self.headers(self.student_token))
        self.assertEqual(other.status_code, 403)
        teacher = self.client.post("/api/predict/single", json=self.payload(0), headers=self.headers(self.teacher_token))
        self.assertEqual(teacher.status_code, 403)
        personal = self.client.post("/api/predict/single", json=self.payload(1, student_id="ST1001"), headers=self.headers(self.student_token))
        self.assertEqual(personal.status_code, 201, personal.get_json())
        history = self.client.get("/api/predictions/history", headers=self.headers(self.student_token)).get_json()["data"]["predictions"]
        self.assertTrue(history)
        self.assertEqual({row["student_id"] for row in history}, {"ST1001"})
        self.assertEqual({row["model_version"] for row in history}, {self.model_version})


if __name__ == "__main__":
    unittest.main()
