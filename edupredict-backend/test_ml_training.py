import atexit
import json
import os
import shutil
import tempfile
import unittest
import time
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch


TEST_ROOT = Path(tempfile.mkdtemp(prefix="edupredict-ml-training-test-"))
atexit.register(shutil.rmtree, TEST_ROOT, True)
os.environ["DATABASE_PATH"] = str(TEST_ROOT / "training.db")
os.environ["DATABASE_URL"] = ""
os.environ["APP_ENV"] = "testing"
os.environ["AUTO_SEED_DEMO_DATA"] = "true"
os.environ["SECRET_KEY"] = "phase-eight-test-signing-key-not-for-production"
os.environ["HDFS_ENABLED"] = "false"
os.environ["HDFS_LOCAL_DEMO_ENABLED"] = "true"
os.environ["HDFS_LOCAL_DEMO_PATH"] = str(TEST_ROOT / "local-storage")

from config import Config  # noqa: E402
import database  # noqa: E402
from main import app  # noqa: E402
from ml_training import service  # noqa: E402
from models import Dataset, IngestionJob, StagedIngestionRow, TrainingJob  # noqa: E402
from orm import dispose_engines, session_scope  # noqa: E402
from storage.factory import initialize_storage, reset_storage_factory  # noqa: E402


def training_rows(count=60, one_class=False, include_target=True, missing=False):
    rows = []
    for index in range(count):
        at_risk = False if one_class else index % 4 == 0
        row = {
            "student_id": f"ML-{index:04d}",
            "age": 18 + (index % 8),
            "gender": "female" if index % 2 else "male",
            "course": ["Computer Science", "Business", "Engineering"][index % 3],
            "semester": f"Semester {(index % 6) + 1}",
            "previous_score": 45 + (index % 12) if at_risk else 72 + (index % 20),
            "current_score": 40 + (index % 15) if at_risk else 75 + (index % 20),
            "failed_subjects": 2 + (index % 3) if at_risk else index % 2,
            "assignment_completion_rate": 48 + (index % 12) if at_risk else 82 + (index % 16),
            "attendance_percentage": 50 + (index % 14) if at_risk else 84 + (index % 15),
            "lms_login_frequency": 3 + (index % 4) if at_risk else 14 + (index % 10),
            "average_session_duration": 8 + (index % 5) if at_risk else 28 + (index % 18),
            "engagement_score": 35 + (index % 16) if at_risk else 76 + (index % 20),
            "financial_support": "no" if at_risk else "yes",
            "retention_status": "not_retained" if at_risk else "retained",
        }
        if include_target:
            row["dropout_status"] = "dropped_out" if at_risk else "retained"
        if missing and index % 7 == 0:
            row["previous_score"] = None
            row["gender"] = None
        rows.append(row)
    return rows


class TestReproducibleMLTraining(unittest.TestCase):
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
                "ML_TRAINING_RANDOM_STATE",
                "ML_TRAINING_TEST_SIZE",
                "ML_TRAINING_MIN_ROWS",
                "ML_TRAINING_N_ESTIMATORS",
                "ML_TRAINING_RECOMMENDED_ROWS",
                "ML_TRAINING_CV_FOLDS",
                "ML_MODEL_BASE_PATH",
            )
        }
        Config.DATABASE_URL = None
        Config.DATABASE_PATH = str(TEST_ROOT / "training.db")
        Config.HDFS_ENABLED = False
        Config.HDFS_LOCAL_DEMO_ENABLED = True
        Config.HDFS_LOCAL_DEMO_PATH = str(TEST_ROOT / "local-storage")
        Config.HDFS_HEALTH_CACHE_SECONDS = 0
        Config.ML_TRAINING_RANDOM_STATE = 42
        Config.ML_TRAINING_TEST_SIZE = 0.2
        Config.ML_TRAINING_MIN_ROWS = 30
        Config.ML_TRAINING_N_ESTIMATORS = 50
        Config.ML_MODEL_BASE_PATH = "/edupredict/models/training"
        dispose_engines()
        reset_storage_factory()
        for suffix in ("", "-wal", "-shm"):
            Path(f"{Config.DATABASE_PATH}{suffix}").unlink(missing_ok=True)
        database.init_db(seed_demo=True)
        initialize_storage()
        Config.ML_TRAINING_RECOMMENDED_ROWS = 50
        Config.ML_TRAINING_CV_FOLDS = 2
        cls.client = app.test_client()
        cls.admin_token = cls._login(Config.DEMO_ADMIN_EMAIL, Config.DEMO_ADMIN_PASSWORD)
        cls.analyst_token = cls._login(Config.DEMO_ANALYST_EMAIL, Config.DEMO_ANALYST_PASSWORD)
        cls.student_token = cls._login(Config.DEMO_STUDENT_EMAIL, Config.DEMO_STUDENT_PASSWORD)
        cls.admin = database.get_user_by_email(Config.DEMO_ADMIN_EMAIL)
        cls.analyst = database.get_user_by_email(Config.DEMO_ANALYST_EMAIL)

    @classmethod
    def tearDownClass(cls):
        dispose_engines()
        reset_storage_factory()
        for name, value in cls.original.items():
            setattr(Config, name, value)

    def setUp(self):
        with session_scope() as session:
            session.query(TrainingJob).delete()
            session.query(service.ModelVersion).filter(
                service.ModelVersion.evidence_status == "verified"
            ).delete(synchronize_session=False)
            session.query(StagedIngestionRow).delete()
            session.query(IngestionJob).delete()
            session.query(Dataset).delete()
        reset_storage_factory()
        initialize_storage()

    @classmethod
    def _login(cls, email, password):
        response = cls.client.post("/api/auth/login", json={"email": email, "password": password})
        if response.status_code != 200:
            raise AssertionError(response.get_json())
        return response.get_json()["token"]

    @staticmethod
    def headers(token):
        return {"Authorization": f"Bearer {token}"}

    def create_dataset(self, rows, owner=None, name="Synthetic Phase 8 Training"):
        owner = owner or self.admin
        with session_scope() as session:
            dataset = Dataset(
                name=name,
                version=f"ml-{os.urandom(5).hex()}",
                source_type="csv",
                storage_uri="database://validated-test-rows",
                checksum="a" * 64,
                validated_checksum="b" * 64,
                row_count=len(rows),
                total_rows=len(rows),
                valid_rows=len(rows),
                status="completed",
                created_by_user_id=owner["id"],
                completed_at=datetime.now(timezone.utc),
            )
            session.add(dataset)
            session.flush()
            job = IngestionJob(
                job_key=f"ing-{os.urandom(6).hex()}",
                dataset_id=dataset.id,
                requested_by_user_id=owner["id"],
                source_uri="upload://synthetic.csv",
                source_type="csv",
                status="completed",
                rows_received=len(rows),
                rows_accepted=len(rows),
                completed_at=datetime.now(timezone.utc),
            )
            session.add(job)
            session.flush()
            for number, row in enumerate(rows, start=2):
                session.add(
                    StagedIngestionRow(
                        ingestion_job_id=job.id,
                        row_number=number,
                        student_id=row.get("student_id", f"ROW-{number}"),
                        normalized_data_json=json.dumps(row),
                    )
                )
            return dataset.id

    def train(self, dataset_id, token=None, target="dropout_status", strategy="baseline", wait=True):
        token = token or self.admin_token
        response = self.client.post(
            "/api/ml-training/jobs",
            json={"dataset_id": dataset_id, "target": target, "strategy": strategy},
            headers=self.headers(token),
        )
        if response.status_code != 202 or not wait:
            return response
        job_key = response.get_json()["data"]["job_key"]
        deadline = time.time() + 30
        while time.time() < deadline:
            current = self.client.get(
                f"/api/ml-training/jobs/{job_key}",
                headers=self.headers(token),
            )
            if current.status_code != 200:
                return current
            if current.get_json()["data"]["status"] in {"completed", "failed"}:
                return current
            time.sleep(0.03)
        self.fail(f"Training job {job_key} did not reach a terminal state.")

    def test_valid_training_real_metrics_saved_loading_and_rbac(self):
        dataset_id = self.create_dataset(training_rows(missing=True))
        response = self.train(dataset_id)
        self.assertEqual(response.status_code, 200, response.get_json())
        job = response.get_json()["data"]
        self.assertEqual(job["status"], "completed")
        self.assertEqual(job["row_count"], 60)
        self.assertEqual(job["parameters"]["random_state"], 42)
        self.assertTrue(0 <= job["metrics"]["accuracy"] <= 1)
        self.assertEqual(len(job["metrics"]["confusion_matrix"]), 2)
        self.assertEqual(set(job["metrics"]["per_class"]), {"retained", "at_risk"})
        self.assertEqual(set(job["metrics"]["averages"]), {"macro", "micro", "weighted"})
        self.assertIn("standard scaling", job["metrics"]["preprocessing"]["numeric"]["scaling"])
        self.assertEqual(job["stage"], "completed")
        self.assertEqual(job["progress"]["completed_steps"], job["progress"]["total_steps"])
        self.assertFalse(job["progress"]["is_estimated"])
        self.assertIsNotNone(job["started_at"])
        self.assertIsNotNone(job["completed_at"])

        connection = database.get_db_connection()
        try:
            events = connection.execute(
                "SELECT action_type, event_status, job_id, metadata_json "
                "FROM audit_trail WHERE job_id = ? ORDER BY id",
                (job["job_key"],),
            ).fetchall()
        finally:
            connection.close()
        lifecycle = {(row["action_type"], row["event_status"]) for row in events}
        self.assertIn(("ML Training Queued", "queued"), lifecycle)
        self.assertIn(("ML Training Started", "running"), lifecycle)
        self.assertIn(("ML Training Completed", "completed"), lifecycle)
        self.assertTrue(all(row["metadata_json"] for row in events))

        model = service.list_models()[0]
        self.assertEqual(model["evidence_status"], "verified")
        loaded = service.load_model_artifact(model["version"])
        prediction = loaded.predict(service.pd.DataFrame(training_rows(1))[service.FEATURES])
        self.assertIn(int(prediction[0]), (0, 1))
        artifact = Path(Config.HDFS_LOCAL_DEMO_PATH) / "models" / "training" / model["version"] / "pipeline.joblib"
        self.assertTrue(artifact.is_file())

        download = self.client.get(
            f"/api/ml-training/models/{model['version']}/artifact",
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(download.status_code, 200)
        self.assertEqual(download.headers["X-Artifact-SHA256"], model["artifact_checksum"])
        self.assertEqual(download.data, artifact.read_bytes())
        student = self.client.get(
            "/api/ml-training/models", headers=self.headers(self.student_token)
        )
        self.assertEqual(student.status_code, 403)
        analyst_dataset = self.create_dataset(training_rows(), owner=self.analyst, name="Analyst synthetic")
        analyst = self.train(analyst_dataset, token=self.analyst_token)
        self.assertEqual(analyst.status_code, 200, analyst.get_json())
        analyst_models = self.client.get(
            "/api/ml-training/models", headers=self.headers(self.analyst_token)
        ).get_json()["data"]["models"]
        self.assertEqual(len(analyst_models), 1)
        forbidden = self.client.get(
            f"/api/ml-training/models/{model['version']}",
            headers=self.headers(self.analyst_token),
        )
        self.assertEqual(forbidden.status_code, 403)

    def test_missing_target_insufficient_rows_and_one_class_fail_honestly(self):

        missing = self.train(self.create_dataset(training_rows(include_target=False)))
        self.assertEqual(missing.status_code, 200)
        self.assertEqual(missing.get_json()["data"]["status"], "failed")
        self.assertEqual(missing.get_json()["data"]["failure_code"], "MISSING_TARGET")

        small = self.train(self.create_dataset(training_rows(count=12)))
        self.assertEqual(small.status_code, 200)
        self.assertEqual(small.get_json()["data"]["status"], "failed")
        self.assertEqual(small.get_json()["data"]["failure_code"], "INSUFFICIENT_ROWS")

        single = self.train(self.create_dataset(training_rows(one_class=True)))
        self.assertEqual(single.status_code, 200)
        self.assertEqual(single.get_json()["data"]["status"], "failed")
        self.assertEqual(single.get_json()["data"]["failure_code"], "ONE_CLASS_DATASET")
        jobs = service.list_training_jobs(self.admin)
        self.assertTrue(all(job["status"] == "failed" for job in jobs))
        self.assertTrue(all(job["metrics"] is None for job in jobs))

    def test_model_comparison_uses_real_cross_validation_and_selected_pipeline(self):
        dataset_id = self.create_dataset(training_rows(count=80, missing=True))
        response = self.train(dataset_id, strategy="model_comparison")
        self.assertEqual(response.status_code, 200, response.get_json())
        job = response.get_json()["data"]
        self.assertEqual(job["status"], "completed")
        comparison = job["metrics"]["model_comparison"]
        self.assertEqual(comparison["strategy"], "model_comparison")
        self.assertEqual(comparison["selection_metric"], "cross_validated_macro_f1")
        self.assertEqual(len(comparison["candidates"]), 3)
        self.assertIn(job["algorithm"], {item["algorithm"] for item in comparison["candidates"]})
        self.assertTrue(all(0 <= item["best_cv_macro_f1"] <= 1 for item in comparison["candidates"]))
        model = service.list_models()[0]
        pipeline = service.load_model_artifact(model["version"])
        self.assertEqual(type(pipeline.named_steps["classifier"]).__name__, job["algorithm"])

    def test_reproducibility_versioning_activation_and_artifact_checksum(self):
        dataset_id = self.create_dataset(training_rows(missing=True))
        first = self.train(dataset_id).get_json()["data"]
        second = self.train(dataset_id).get_json()["data"]
        self.assertEqual(first["metrics"], second["metrics"])
        models = [model for model in service.list_models() if model["evidence_status"] == "verified"]
        self.assertEqual(len(models), 2)
        self.assertNotEqual(models[0]["version"], models[1]["version"])
        activated = self.client.post(
            f"/api/ml-training/models/{models[1]['version']}/activate",
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(activated.status_code, 200, activated.get_json())
        active = [model for model in service.list_models() if model["is_active"]]
        self.assertEqual([model["version"] for model in active], [models[1]["version"]])

        artifact_path = Path(Config.HDFS_LOCAL_DEMO_PATH) / "models" / "training" / models[1]["version"] / "pipeline.joblib"
        artifact_path.write_bytes(artifact_path.read_bytes() + b"tampered")
        with self.assertRaises(service.MLTrainingError) as raised:
            service.load_model_artifact(models[1]["version"])
        self.assertEqual(raised.exception.code, "MODEL_ARTIFACT_MISMATCH")

    def test_concurrent_prevention_and_failure_record(self):
        dataset_id = self.create_dataset(training_rows())
        with session_scope() as session:
            session.add(
                TrainingJob(
                    job_key="train-already-running",
                    dataset_id=dataset_id,
                    requested_by_user_id=self.admin["id"],
                    algorithm=service.ALGORITHM,
                    status="running",
                )
            )
        conflict = self.train(dataset_id)
        self.assertEqual(conflict.status_code, 409)
        self.assertEqual(conflict.get_json()["error"]["code"], "TRAINING_ALREADY_RUNNING")
        with session_scope() as session:
            session.query(TrainingJob).delete()

        with patch.object(
            service,
            "_store_artifacts",
            side_effect=service.MLTrainingError(
                "MODEL_STORAGE_UNAVAILABLE", "Synthetic storage failure.", 503
            ),
        ):
            failed = self.train(dataset_id)
        self.assertEqual(failed.status_code, 200)
        record = failed.get_json()["data"]
        self.assertEqual(record["status"], "failed")
        self.assertIsNone(record["metrics"])
        self.assertEqual(record["error"], "Synthetic storage failure.")

        self.assertEqual(record["failure_code"], "MODEL_STORAGE_UNAVAILABLE")
    def test_legacy_registry_metrics_are_not_presented_as_verified(self):
        with session_scope() as session:
            if not session.scalar(
                service.select(service.ModelVersion).where(
                    service.ModelVersion.evidence_status == "legacy_unverified"
                )
            ):
                session.add(
                    service.ModelVersion(
                        version_id="legacy-test-v1",
                        accuracy=0.5,
                        precision=0.5,
                        recall=0.5,
                        f1_score=0.5,
                        evidence_status="legacy_unverified",
                    )
                )
        legacy = [model for model in service.list_models() if model["evidence_status"] != "verified"]
        self.assertTrue(legacy)
        self.assertTrue(all(model["metrics"] is None for model in legacy))
        activation = self.client.post(
            f"/api/ml-training/models/{legacy[0]['version']}/activate",
            headers=self.headers(self.admin_token),
        )
        self.assertEqual(activation.status_code, 409)
        self.assertEqual(activation.get_json()["error"]["code"], "MODEL_NOT_VERIFIED")


if __name__ == "__main__":
    unittest.main()
