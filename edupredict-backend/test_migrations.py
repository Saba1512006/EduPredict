import os
import tempfile
import unittest
from pathlib import Path

from werkzeug.security import generate_password_hash

from config import Config
import database
from migration_runner import (
    _migration_012_normalize_profile_dates,
    migration_status,
    upgrade_database,
)
from models import Dataset
from orm import dispose_engines, session_scope


TEST_DATABASE = str(Path(tempfile.gettempdir()) / "edupredict_migrations.db")


class TestDatabaseMigrations(unittest.TestCase):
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
        database.init_db(seed_demo=False)

    @classmethod
    def tearDownClass(cls):
        dispose_engines()
        for suffix in ("", "-wal", "-shm"):
            try:
                Path(f"{TEST_DATABASE}{suffix}").unlink()
            except FileNotFoundError:
                pass

    def test_all_versioned_migrations_are_applied(self):
        status = migration_status()
        self.assertTrue(status)
        self.assertTrue(all(item["status"] == "applied" for item in status))

    def test_required_core_tables_and_user_lifecycle_columns_exist(self):
        required_tables = {
            "users",
            "students",
            "attendance_records",
            "academic_records",
            "lms_activity_records",
            "datasets",
            "ingestion_jobs",
            "ingestion_staged_rows",
            "ingestion_rejected_rows",
            "ingestion_academic_records",
            "ingestion_attendance_records",
            "ingestion_lms_activity_records",
            "ingestion_outcome_records",
            "dataset_artifact_payloads",
            "model_versions",
            "training_jobs",
            "predictions",
            "risk_alerts",
            "notifications",
            "audit_trail",
            "support_requests",
            "student_semester_levels",
            "student_profile_statuses",
            "schema_migrations",
        }
        connection = database.get_db_connection()
        try:
            tables = {
                row["name"]
                for row in connection.execute(
                    "SELECT name FROM sqlite_master WHERE type='table'"
                )
            }
            user_columns = {
                row["name"] for row in connection.execute("PRAGMA table_info(users)")
            }
            student_columns = {
                row["name"] for row in connection.execute("PRAGMA table_info(students)")
            }
            analyst_columns = {
                row["name"] for row in connection.execute("PRAGMA table_info(analysts)")
            }
            dataset_columns = {
                row["name"] for row in connection.execute("PRAGMA table_info(datasets)")
            }
            ingestion_columns = {
                row["name"] for row in connection.execute("PRAGMA table_info(ingestion_jobs)")
            }
            model_columns = {
                row["name"] for row in connection.execute("PRAGMA table_info(model_versions)")
            }
            training_columns = {
                row["name"] for row in connection.execute("PRAGMA table_info(training_jobs)")
            }
            training_indexes = {
                row["name"] for row in connection.execute("PRAGMA index_list(training_jobs)")
            }
            prediction_columns = {
                row["name"] for row in connection.execute("PRAGMA table_info(predictions)")
            }
            alert_columns = {
                row["name"] for row in connection.execute("PRAGMA table_info(risk_alerts)")
            }
            alert_indexes = {
                row["name"] for row in connection.execute("PRAGMA index_list(risk_alerts)")
            }
            foreign_keys = list(connection.execute("PRAGMA foreign_key_list(predictions)"))
            foreign_keys_enabled = connection.execute("PRAGMA foreign_keys").fetchone()[0]
            semester_level_count = connection.execute(
                "SELECT COUNT(*) FROM student_semester_levels"
            ).fetchone()[0]
            student_status_count = connection.execute(
                "SELECT COUNT(*) FROM student_profile_statuses"
            ).fetchone()[0]
        finally:
            connection.close()

        self.assertTrue(required_tables.issubset(tables))
        self.assertEqual(semester_level_count, 8)
        self.assertEqual(student_status_count, 4)
        self.assertTrue(
            {"updated_at", "is_active", "token_version", "last_login_at",
             "login_count", "contact_number", "start_date",
             "notification_preferences_json", "profile_notes", "status_reason",
             "created_by_user_id", "updated_by_user_id"}.issubset(
                user_columns
            )
        )
        self.assertGreaterEqual(len(foreign_keys), 2)
        self.assertEqual(foreign_keys_enabled, 1)
        self.assertTrue({
            "enrollment_date", "batch", "guardian_contact", "performance_notes",
            "extracurriculars", "updated_at"
        }.issubset(student_columns))
        self.assertTrue({"access_scope", "assigned_tasks", "updated_at"}.issubset(analyst_columns))
        self.assertTrue({
            "original_filename", "safe_filename", "file_size_bytes", "total_rows",
            "valid_rows", "invalid_rows", "duplicate_rows", "validation_summary_json",
            "validated_at", "completed_at", "storage_backend", "storage_status",
            "raw_storage_path", "validated_storage_path", "rejected_storage_path",
            "metadata_storage_path", "source_checksum", "validated_checksum",
            "stored_size_bytes", "storage_error", "storage_attempted_at", "stored_at",
            "integrity_status"
            , "version_group_key", "version_number", "previous_dataset_id",
            "change_log"
        }.issubset(dataset_columns))
        self.assertTrue({
            "checksum", "result_summary_json", "failure_reason", "validated_at", "updated_at"
        }.issubset(ingestion_columns))
        self.assertTrue({
            "dataset_id", "algorithm", "target_column", "features_json",
            "metrics_json", "confusion_matrix_json", "classification_report_json",
            "feature_importance_json", "artifact_storage_path", "artifact_checksum",
            "library_versions_json", "evidence_status"
        }.issubset(model_columns))
        self.assertTrue({
            "target_column", "dataset_checksum", "random_state", "test_size",
            "row_count", "class_distribution_json", "artifact_checksum", "updated_at"
        }.issubset(training_columns))
        self.assertIn("uq_training_single_active", training_indexes)
        self.assertTrue({
            "dataset_id", "requested_by_user_id", "batch_key", "prediction_type",
            "predicted_class", "predicted_label", "retention_probability",
            "risk_score", "target_column", "input_source", "disclaimer"
        }.issubset(prediction_columns))
        self.assertTrue({
            "alert_key", "suppression_key", "recipient_role", "recipient_user_id",
            "read_at", "resolution_note", "suppression_until", "updated_at"
        }.issubset(alert_columns))
        self.assertIn("uq_risk_alert_key", alert_indexes)

    def test_reapplying_migrations_is_idempotent_and_preserves_data(self):
        connection = database.get_db_connection()
        try:
            connection.execute(
                """
                INSERT OR IGNORE INTO users
                    (email, password_hash, name, role, department)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    "migration-preservation@edupredict.com",
                    generate_password_hash("Migration-Test-2026!"),
                    "Migration Preservation",
                    "student",
                    "Testing",
                ),
            )
            connection.commit()
        finally:
            connection.close()

        self.assertEqual(upgrade_database(), [])

        connection = database.get_db_connection()
        try:
            count = connection.execute(
                "SELECT COUNT(*) FROM users WHERE email = ?",
                ("migration-preservation@edupredict.com",),
            ).fetchone()[0]
        finally:
            connection.close()
        self.assertEqual(count, 1)

    def test_legacy_enrollment_timestamp_is_normalized_without_deleting_student(self):
        connection = database.get_db_connection()
        try:
            connection.execute(
                """
                INSERT OR IGNORE INTO students
                    (student_id, name, email, status, enrollment_date)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    "MIG-DATE-001",
                    "Migration Date Student",
                    "migration-date@example.invalid",
                    "Active",
                    "2026-07-03 22:28:06",
                ),
            )
            connection.commit()
        finally:
            connection.close()

        from orm import get_engine

        with get_engine().begin() as orm_connection:
            _migration_012_normalize_profile_dates(orm_connection)

        connection = database.get_db_connection()
        try:
            row = connection.execute(
                "SELECT enrollment_date FROM students WHERE student_id = ?",
                ("MIG-DATE-001",),
            ).fetchone()
        finally:
            connection.close()
        self.assertIsNotNone(row)
        self.assertEqual(row["enrollment_date"], "2026-07-03")

    def test_session_scope_rolls_back_failed_transaction(self):
        try:
            with session_scope() as session:
                session.add(
                    Dataset(
                        name="rollback-test",
                        version="v1",
                        source_type="test",
                        storage_uri="memory://rollback-test",
                    )
                )
                session.flush()
                raise RuntimeError("force rollback")
        except RuntimeError:
            pass

        with session_scope() as session:
            count = session.query(Dataset).filter_by(name="rollback-test").count()
        self.assertEqual(count, 0)


if __name__ == "__main__":
    unittest.main()
