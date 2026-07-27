import hashlib

from sqlalchemy import inspect, text

from models import Base
from orm import get_engine


def _add_column_if_missing(connection, table_name, column_name, ddl):
    columns = {column["name"] for column in inspect(connection).get_columns(table_name)}
    if column_name not in columns:
        connection.execute(
            text(f"ALTER TABLE {table_name} ADD COLUMN {column_name} {ddl}")
        )


def _migration_001_auth_lifecycle(connection):
    tables = set(inspect(connection).get_table_names())
    if "users" not in tables:
        return

    _add_column_if_missing(connection, "users", "updated_at", "TIMESTAMP")
    _add_column_if_missing(
        connection, "users", "is_active", "BOOLEAN NOT NULL DEFAULT 1"
    )
    _add_column_if_missing(
        connection, "users", "token_version", "INTEGER NOT NULL DEFAULT 0"
    )
    _add_column_if_missing(connection, "users", "last_login_at", "TIMESTAMP")
    connection.execute(
        text(
            "UPDATE users SET updated_at = COALESCE(updated_at, created_at, CURRENT_TIMESTAMP)"
        )
    )
    connection.execute(text("CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)"))
    connection.execute(
        text("CREATE INDEX IF NOT EXISTS idx_users_is_active ON users(is_active)")
    )


def _migration_002_core_entities(connection):
    # checkfirst=True preserves every existing legacy table and only creates
    # missing ORM-managed entities.
    Base.metadata.create_all(bind=connection, checkfirst=True)


def _migration_003_real_data_ingestion(connection):
    dataset_columns = {
        "original_filename": "VARCHAR(255)",
        "safe_filename": "VARCHAR(255)",
        "file_size_bytes": "INTEGER",
        "total_rows": "INTEGER NOT NULL DEFAULT 0",
        "valid_rows": "INTEGER NOT NULL DEFAULT 0",
        "invalid_rows": "INTEGER NOT NULL DEFAULT 0",
        "duplicate_rows": "INTEGER NOT NULL DEFAULT 0",
        "existing_record_conflicts": "INTEGER NOT NULL DEFAULT 0",
        "validation_summary_json": "TEXT",
        "validated_at": "TIMESTAMP",
        "completed_at": "TIMESTAMP",
    }
    for name, ddl in dataset_columns.items():
        _add_column_if_missing(connection, "datasets", name, ddl)

    job_columns = {
        "original_filename": "VARCHAR(255)",
        "safe_filename": "VARCHAR(255)",
        "checksum": "VARCHAR(128)",
        "file_size_bytes": "INTEGER",
        "duplicate_rows": "INTEGER NOT NULL DEFAULT 0",
        "existing_record_conflicts": "INTEGER NOT NULL DEFAULT 0",
        "validation_summary_json": "TEXT",
        "result_summary_json": "TEXT",
        "failure_reason": "TEXT",
        "validated_at": "TIMESTAMP",
        "updated_at": "TIMESTAMP",
    }
    for name, ddl in job_columns.items():
        _add_column_if_missing(connection, "ingestion_jobs", name, ddl)

    Base.metadata.create_all(bind=connection, checkfirst=True)
    connection.execute(
        text("CREATE INDEX IF NOT EXISTS idx_datasets_checksum ON datasets(checksum)")
    )


def _migration_004_complete_ingestion_entity_tables(connection):
    # A development auto-reloader can observe migration code while a multi-file
    # source update is still settling. Never rewrite an applied migration: this
    # additive repair makes the Phase 5 entity creation independently verifiable.
    Base.metadata.create_all(bind=connection, checkfirst=True)
    required = {
        "ingestion_staged_rows",
        "ingestion_rejected_rows",
        "ingestion_academic_records",
        "ingestion_attendance_records",
        "ingestion_lms_activity_records",
        "ingestion_outcome_records",
    }
    available = set(inspect(connection).get_table_names())
    missing = required - available
    if missing:
        raise RuntimeError(
            "Phase 5 ingestion tables were not created: " + ", ".join(sorted(missing))
        )
    connection.execute(
        text("CREATE INDEX IF NOT EXISTS idx_ingestion_checksum ON ingestion_jobs(checksum)")
    )


def _migration_005_storage_integration(connection):
    dataset_columns = {
        "storage_backend": "VARCHAR(32)",
        "storage_status": "VARCHAR(32) NOT NULL DEFAULT 'pending'",
        "raw_storage_path": "TEXT",
        "validated_storage_path": "TEXT",
        "rejected_storage_path": "TEXT",
        "metadata_storage_path": "TEXT",
        "source_checksum": "VARCHAR(128)",
        "validated_checksum": "VARCHAR(128)",
        "stored_size_bytes": "INTEGER",
        "storage_error": "TEXT",
        "storage_attempted_at": "TIMESTAMP",
        "stored_at": "TIMESTAMP",
        "integrity_status": "VARCHAR(32) NOT NULL DEFAULT 'unverified'",
    }
    for name, ddl in dataset_columns.items():
        _add_column_if_missing(connection, "datasets", name, ddl)

    # Creates dataset_artifact_payloads without touching any existing entity.
    Base.metadata.create_all(bind=connection, checkfirst=True)
    connection.execute(
        text(
            "CREATE INDEX IF NOT EXISTS idx_datasets_storage_status "
            "ON datasets(storage_status)"
        )
    )
    connection.execute(
        text(
            "CREATE INDEX IF NOT EXISTS idx_datasets_storage_backend "
            "ON datasets(storage_backend)"
        )
    )
    connection.execute(
        text(
            "CREATE INDEX IF NOT EXISTS idx_ingestion_requester_created "
            "ON ingestion_jobs(requested_by_user_id, created_at)"
        )
    )


def _migration_006_genuine_mapreduce(connection):
    """Extend the existing legacy Hadoop queue without deleting old rows."""

    tables = set(inspect(connection).get_table_names())
    if "hadoop_jobs" not in tables:
        Base.metadata.create_all(bind=connection, checkfirst=True)
        tables = set(inspect(connection).get_table_names())
    if "hadoop_jobs" not in tables:
        raise RuntimeError("The MapReduce job table could not be created.")

    columns = {
        "dataset_id": "INTEGER",
        "requested_by_user_id": "INTEGER",
        "job_type": "VARCHAR(64) NOT NULL DEFAULT 'student_engagement'",
        "requested_mode": "VARCHAR(32) NOT NULL DEFAULT 'auto'",
        "execution_mode": "VARCHAR(32) NOT NULL DEFAULT 'legacy_unverified'",
        "backend_label": "VARCHAR(128)",
        "input_path": "TEXT",
        "output_path": "TEXT",
        "command_json": "TEXT",
        "stdout_log": "TEXT",
        "stderr_log": "TEXT",
        "output_preview_json": "TEXT",
        "result_summary_json": "TEXT",
        "queued_at": "TIMESTAMP",
        "completed_at": "TIMESTAMP",
        "updated_at": "TIMESTAMP",
        "return_code": "INTEGER",
        "input_record_count": "INTEGER NOT NULL DEFAULT 0",
        "output_record_count": "INTEGER NOT NULL DEFAULT 0",
        "malformed_record_count": "INTEGER NOT NULL DEFAULT 0",
        "attempt_number": "INTEGER NOT NULL DEFAULT 1",
        "retry_of_job_id": "VARCHAR(96)",
        "verified_execution": "BOOLEAN NOT NULL DEFAULT 0",
    }
    for name, ddl in columns.items():
        _add_column_if_missing(connection, "hadoop_jobs", name, ddl)

    connection.execute(
        text(
            "UPDATE hadoop_jobs SET queued_at = COALESCE(queued_at, started_at, CURRENT_TIMESTAMP), "
            "updated_at = COALESCE(updated_at, started_at, CURRENT_TIMESTAMP)"
        )
    )
    connection.execute(
        text(
            "UPDATE hadoop_jobs SET execution_mode = 'legacy_unverified', "
            "verified_execution = 0 WHERE dataset_id IS NULL"
        )
    )
    connection.execute(
        text(
            "CREATE INDEX IF NOT EXISTS idx_mapreduce_status_started "
            "ON hadoop_jobs(status, started_at)"
        )
    )
    connection.execute(
        text(
            "CREATE INDEX IF NOT EXISTS idx_mapreduce_dataset "
            "ON hadoop_jobs(dataset_id)"
        )
    )
    connection.execute(
        text(
            "CREATE INDEX IF NOT EXISTS idx_mapreduce_requester "
            "ON hadoop_jobs(requested_by_user_id)"
        )
    )


def _migration_007_reproducible_ml_training(connection):
    """Add verifiable training evidence without rewriting legacy registry rows."""

    Base.metadata.create_all(bind=connection, checkfirst=True)
    model_columns = {
        "dataset_id": "INTEGER",
        "requested_by_user_id": "INTEGER",
        "model_name": "VARCHAR(255)",
        "algorithm": "VARCHAR(128)",
        "target_column": "VARCHAR(64)",
        "features_json": "TEXT",
        "parameters_json": "TEXT",
        "metrics_json": "TEXT",
        "confusion_matrix_json": "TEXT",
        "classification_report_json": "TEXT",
        "feature_importance_json": "TEXT",
        "class_labels_json": "TEXT",
        "roc_auc": "FLOAT",
        "train_row_count": "INTEGER",
        "test_row_count": "INTEGER",
        "total_row_count": "INTEGER",
        "dataset_checksum": "VARCHAR(128)",
        "random_state": "INTEGER",
        "test_size": "FLOAT",
        "artifact_storage_backend": "VARCHAR(32)",
        "artifact_storage_path": "TEXT",
        "preprocessor_storage_path": "TEXT",
        "metadata_storage_path": "TEXT",
        "artifact_checksum": "VARCHAR(128)",
        "preprocessor_checksum": "VARCHAR(128)",
        "artifact_size_bytes": "INTEGER",
        "library_versions_json": "TEXT",
        "evidence_status": "VARCHAR(32) NOT NULL DEFAULT 'legacy_unverified'",
    }
    for name, ddl in model_columns.items():
        _add_column_if_missing(connection, "model_versions", name, ddl)

    job_columns = {
        "target_column": "VARCHAR(64)",
        "features_json": "TEXT",
        "dataset_checksum": "VARCHAR(128)",
        "random_state": "INTEGER",
        "test_size": "FLOAT",
        "row_count": "INTEGER",
        "class_distribution_json": "TEXT",
        "library_versions_json": "TEXT",
        "artifact_storage_path": "TEXT",
        "artifact_checksum": "VARCHAR(128)",
        "updated_at": "TIMESTAMP",
    }
    for name, ddl in job_columns.items():
        _add_column_if_missing(connection, "training_jobs", name, ddl)

    connection.execute(
        text(
            "UPDATE model_versions SET evidence_status = 'legacy_unverified' "
            "WHERE evidence_status IS NULL OR TRIM(evidence_status) = ''"
        )
    )
    connection.execute(
        text(
            "UPDATE training_jobs SET updated_at = COALESCE(updated_at, completed_at, started_at, created_at)"
        )
    )
    connection.execute(
        text("CREATE INDEX IF NOT EXISTS idx_models_evidence ON model_versions(evidence_status)")
    )
    connection.execute(
        text("CREATE INDEX IF NOT EXISTS idx_models_dataset ON model_versions(dataset_id)")
    )
    connection.execute(
        text("CREATE INDEX IF NOT EXISTS idx_training_dataset ON training_jobs(dataset_id)")
    )
    connection.execute(
        text("CREATE INDEX IF NOT EXISTS idx_training_requester ON training_jobs(requested_by_user_id)")
    )
    connection.execute(
        text(
            "CREATE UNIQUE INDEX IF NOT EXISTS uq_training_single_active "
            "ON training_jobs ((1)) WHERE status IN ('queued', 'running')"
        )
    )


def _migration_008_genuine_predictions_and_alerts(connection):
    """Add prediction provenance and actionable alert lifecycle metadata."""

    Base.metadata.create_all(bind=connection, checkfirst=True)
    prediction_columns = {
        "dataset_id": "INTEGER",
        "requested_by_user_id": "INTEGER",
        "batch_key": "VARCHAR(64)",
        "prediction_type": "VARCHAR(32) NOT NULL DEFAULT 'single'",
        "predicted_class": "INTEGER",
        "predicted_label": "VARCHAR(64)",
        "retention_probability": "FLOAT",
        "risk_score": "FLOAT",
        "target_column": "VARCHAR(64)",
        "input_source": "VARCHAR(64)",
        "disclaimer": "TEXT",
    }
    for name, ddl in prediction_columns.items():
        _add_column_if_missing(connection, "predictions", name, ddl)

    alert_columns = {
        "alert_key": "VARCHAR(64)",
        "suppression_key": "VARCHAR(255)",
        "recipient_role": "VARCHAR(50)",
        "recipient_user_id": "INTEGER",
        "read_at": "TIMESTAMP",
        "resolution_note": "TEXT",
        "suppression_until": "TIMESTAMP",
        "updated_at": "TIMESTAMP",
    }
    for name, ddl in alert_columns.items():
        _add_column_if_missing(connection, "risk_alerts", name, ddl)

    connection.execute(text("CREATE INDEX IF NOT EXISTS idx_predictions_batch ON predictions(batch_key)"))
    connection.execute(text("CREATE INDEX IF NOT EXISTS idx_predictions_requester ON predictions(requested_by_user_id)"))
    connection.execute(text("CREATE INDEX IF NOT EXISTS idx_predictions_dataset ON predictions(dataset_id)"))
    connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_risk_alert_key ON risk_alerts(alert_key) WHERE alert_key IS NOT NULL"))
    connection.execute(text("CREATE INDEX IF NOT EXISTS idx_risk_alert_suppression ON risk_alerts(suppression_key, suppression_until)"))
    connection.execute(text("CREATE INDEX IF NOT EXISTS idx_risk_alert_recipient ON risk_alerts(recipient_user_id, status, created_at)"))


def _migration_009_account_profile_metadata(connection):
    """Add optional account metadata without replacing any role profile."""
    user_columns = {
        "login_count": "INTEGER NOT NULL DEFAULT 0",
        "contact_number": "VARCHAR(32)",
        "start_date": "DATE",
        "notification_preferences_json": "TEXT",
        "profile_notes": "TEXT",
        "status_reason": "TEXT",
        "created_by_user_id": "INTEGER",
        "updated_by_user_id": "INTEGER",
    }
    student_columns = {
        "enrollment_date": "DATE",
        "batch": "VARCHAR(64)",
        "guardian_contact": "VARCHAR(32)",
        "performance_notes": "TEXT",
        "extracurriculars": "TEXT",
        "updated_at": "TIMESTAMP",
    }
    teacher_columns = {"updated_at": "TIMESTAMP"}
    analyst_columns = {
        "access_scope": "VARCHAR(64) NOT NULL DEFAULT 'department'",
        "assigned_tasks": "TEXT",
        "updated_at": "TIMESTAMP",
    }
    for table_name, columns in (
        ("users", user_columns),
        ("students", student_columns),
        ("teachers", teacher_columns),
        ("analysts", analyst_columns),
    ):
        for name, ddl in columns.items():
            _add_column_if_missing(connection, table_name, name, ddl)

    connection.execute(text("UPDATE users SET login_count = COALESCE(login_count, 0)"))
    connection.execute(text("UPDATE students SET enrollment_date = COALESCE(enrollment_date, (SELECT MIN(se.enrollment_date) FROM student_enrollments se WHERE se.student_id = students.student_id))"))
    connection.execute(text("CREATE INDEX IF NOT EXISTS idx_users_last_login ON users(last_login_at)"))
    connection.execute(text("CREATE INDEX IF NOT EXISTS idx_students_batch ON students(batch)"))
    connection.execute(text("CREATE INDEX IF NOT EXISTS idx_analysts_access_scope ON analysts(access_scope)"))


def _migration_010_student_reference_catalogs(connection):
    """Add configurable academic-level and student-lifecycle references."""
    connection.execute(text("""
        CREATE TABLE IF NOT EXISTS student_semester_levels (
            code VARCHAR(32) PRIMARY KEY,
            label VARCHAR(64) NOT NULL UNIQUE,
            sort_order INTEGER NOT NULL UNIQUE,
            is_active BOOLEAN NOT NULL DEFAULT 1,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP
        )
    """))
    connection.execute(text("""
        CREATE TABLE IF NOT EXISTS student_profile_statuses (
            code VARCHAR(32) PRIMARY KEY,
            label VARCHAR(64) NOT NULL UNIQUE,
            description VARCHAR(255) NOT NULL,
            counts_as_current BOOLEAN NOT NULL DEFAULT 0,
            is_active BOOLEAN NOT NULL DEFAULT 1,
            sort_order INTEGER NOT NULL UNIQUE,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP
        )
    """))

    for number in range(1, 9):
        connection.execute(
            text("""
                INSERT OR IGNORE INTO student_semester_levels
                    (code, label, sort_order, is_active)
                VALUES (:code, :label, :sort_order, 1)
            """),
            {"code": f"SEM-{number:02d}", "label": f"Semester {number}", "sort_order": number},
        )

    statuses = (
        ("ACTIVE", "Active", "Currently enrolled and included in current-student academic operations.", 1, 1),
        ("ON_LEAVE", "On Leave", "Temporarily away; history and portal account are preserved.", 0, 2),
        ("GRADUATED", "Graduated", "Programme completed; the profile remains available as historical evidence.", 0, 3),
        ("WITHDRAWN", "Withdrawn", "No longer enrolled; historical records remain preserved.", 0, 4),
    )
    for code, label, description, counts_as_current, sort_order in statuses:
        connection.execute(
            text("""
                INSERT OR IGNORE INTO student_profile_statuses
                    (code, label, description, counts_as_current, is_active, sort_order)
                VALUES (:code, :label, :description, :counts_as_current, 1, :sort_order)
            """),
            {
                "code": code,
                "label": label,
                "description": description,
                "counts_as_current": counts_as_current,
                "sort_order": sort_order,
            },
        )

    connection.execute(text("CREATE INDEX IF NOT EXISTS idx_student_semester_levels_active ON student_semester_levels(is_active, sort_order)"))
    connection.execute(text("CREATE INDEX IF NOT EXISTS idx_student_profile_statuses_active ON student_profile_statuses(is_active, sort_order)"))


def _migration_011_dataset_provenance_and_versions(connection):
    """Add stable dataset provenance and version-chain metadata without replacing history."""
    columns = {
        "version_group_key": "VARCHAR(255)",
        "version_number": "INTEGER NOT NULL DEFAULT 1",
        "previous_dataset_id": "INTEGER",
        "change_log": "TEXT",
    }
    for name, ddl in columns.items():
        _add_column_if_missing(connection, "datasets", name, ddl)

    connection.execute(text("""
        UPDATE datasets
        SET version_group_key = lower(replace(trim(COALESCE(name, 'dataset')), ' ', '_'))
        WHERE version_group_key IS NULL OR trim(version_group_key) = ''
    """))
    connection.execute(text("""
        WITH ranked AS (
            SELECT id,
                   ROW_NUMBER() OVER (
                       PARTITION BY version_group_key
                       ORDER BY created_at, id
                   ) AS sequence_number,
                   LAG(id) OVER (
                       PARTITION BY version_group_key
                       ORDER BY created_at, id
                   ) AS previous_id
            FROM datasets
        )
        UPDATE datasets
        SET version_number = COALESCE(
                (SELECT sequence_number FROM ranked WHERE ranked.id = datasets.id),
                1
            ),
            previous_dataset_id = (
                SELECT previous_id FROM ranked WHERE ranked.id = datasets.id
            )
    """))
    connection.execute(text(
        "CREATE INDEX IF NOT EXISTS idx_datasets_version_group "
        "ON datasets(version_group_key, version_number)"
    ))


def _migration_012_normalize_profile_dates(connection):
    """Normalize valid legacy timestamps stored in date-only profile fields."""
    connection.execute(text(
        """
        UPDATE students
           SET enrollment_date = date(enrollment_date)
         WHERE enrollment_date IS NOT NULL
           AND TRIM(enrollment_date) <> ''
           AND date(enrollment_date) IS NOT NULL
           AND enrollment_date <> date(enrollment_date)
        """
    ))


def _migration_013_persistent_login_rate_limits(connection):
    """Add persistent, hashed login-failure counters without changing user data."""
    connection.execute(text(
        """
        CREATE TABLE IF NOT EXISTS auth_login_limits (
            subject_hash VARCHAR(64) PRIMARY KEY,
            failure_count INTEGER NOT NULL DEFAULT 0,
            window_started_at TIMESTAMP NOT NULL,
            last_failed_at TIMESTAMP NOT NULL,
            locked_until TIMESTAMP
        )
        """
    ))
    connection.execute(text(
        "CREATE INDEX IF NOT EXISTS idx_auth_login_limits_locked "
        "ON auth_login_limits(locked_until)"
    ))



def _migration_014_educational_event_ingestion(connection):
    """Add an append-only event ledger for authenticated near-real-time inputs."""
    connection.execute(text(
        """
        CREATE TABLE IF NOT EXISTS educational_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_key VARCHAR(128) NOT NULL UNIQUE,
            event_type VARCHAR(64) NOT NULL,
            source VARCHAR(128) NOT NULL,
            payload_json TEXT NOT NULL,
            status VARCHAR(32) NOT NULL DEFAULT 'received',
            error_message TEXT,
            received_by_user_id INTEGER,
            received_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            processed_at TIMESTAMP,
            FOREIGN KEY (received_by_user_id) REFERENCES users(id) ON DELETE SET NULL
        )
        """
    ))
    connection.execute(text(
        "CREATE INDEX IF NOT EXISTS idx_educational_events_type_received "
        "ON educational_events(event_type, received_at)"
    ))
    connection.execute(text(
        "CREATE INDEX IF NOT EXISTS idx_educational_events_status_received "
        "ON educational_events(status, received_at)"
    ))



def _migration_015_anomaly_evidence_status(connection):
    """Separate calculated anomaly evidence from legacy unverified rows."""
    _add_column_if_missing(
        connection,
        "anomalies",
        "evidence_status",
        "VARCHAR(32) NOT NULL DEFAULT 'legacy_unverified'",
    )
    connection.execute(text(
        """
        UPDATE anomalies
           SET evidence_status = 'legacy_unverified'
         WHERE evidence_status IS NULL OR trim(evidence_status) = ''
        """
    ))
    connection.execute(text(
        "CREATE INDEX IF NOT EXISTS idx_anomalies_evidence_status "
        "ON anomalies(evidence_status, detected_at)"
    ))



def _migration_016_training_observability(connection):
    """Persist genuine training lifecycle stages and safe failure evidence."""
    columns = {
        "stage": "VARCHAR(64)",
        "progress_current": "INTEGER NOT NULL DEFAULT 0",
        "progress_total": "INTEGER NOT NULL DEFAULT 6",
        "heartbeat_at": "TIMESTAMP",
        "failure_code": "VARCHAR(64)",
        "failure_details_json": "TEXT",
        "training_strategy": "VARCHAR(64) NOT NULL DEFAULT 'baseline'",
    }
    for name, ddl in columns.items():
        _add_column_if_missing(connection, "training_jobs", name, ddl)
    connection.execute(text(
        """
        UPDATE training_jobs
           SET stage = CASE status
               WHEN 'queued' THEN 'queued'
               WHEN 'running' THEN 'training_model'
               WHEN 'completed' THEN 'completed'
               WHEN 'failed' THEN 'failed'
               ELSE COALESCE(stage, status)
           END,
               progress_current = CASE WHEN status = 'completed' THEN 6 ELSE COALESCE(progress_current, 0) END,
               progress_total = COALESCE(progress_total, 6),
               training_strategy = COALESCE(NULLIF(training_strategy, ''), 'baseline')
        """
    ))
    connection.execute(text(
        "CREATE INDEX IF NOT EXISTS idx_training_stage_updated "
        "ON training_jobs(status, stage, updated_at)"
    ))



def _migration_017_detailed_audit_evidence(connection):
    """Add searchable audit evidence without rewriting or deleting old events."""
    columns = {
        "actor_user_id": "INTEGER",
        "actor_role": "VARCHAR(50)",
        "category": "VARCHAR(32) NOT NULL DEFAULT 'system'",
        "event_status": "VARCHAR(32) NOT NULL DEFAULT 'recorded'",
        "severity": "VARCHAR(16) NOT NULL DEFAULT 'low'",
        "entity_type": "VARCHAR(64)",
        "entity_id": "VARCHAR(128)",
        "entity_name": "VARCHAR(255)",
        "job_id": "VARCHAR(128)",
        "metadata_json": "TEXT",
        "changed_fields_json": "TEXT",
        "user_agent": "VARCHAR(512)",
    }
    for name, ddl in columns.items():
        _add_column_if_missing(connection, "audit_trail", name, ddl)

    connection.execute(text(
        """
        UPDATE audit_trail
           SET actor_user_id = COALESCE(actor_user_id,
                   (SELECT id FROM users WHERE lower(users.email) = lower(audit_trail.user_email) LIMIT 1)),
               actor_role = COALESCE(actor_role,
                   (SELECT role FROM users WHERE lower(users.email) = lower(audit_trail.user_email) LIMIT 1)),
               category = CASE
                   WHEN lower(action_type) LIKE '%attendance%' OR lower(action_type) LIKE '%grade%'
                     OR lower(action_type) LIKE '%mark%' OR lower(action_type) LIKE '%enroll%'
                     OR lower(action_type) LIKE '%course%' OR lower(action_type) LIKE '%assignment%' THEN 'academic'
                   WHEN lower(action_type) LIKE '%dataset%' OR lower(action_type) LIKE '%ingestion%'
                     OR lower(action_type) LIKE '%storage%' OR lower(action_type) LIKE '%mapreduce%'
                     OR lower(action_type) LIKE '%training%' OR lower(action_type) LIKE '%model%'
                     OR lower(action_type) LIKE '%prediction%' OR lower(action_type) LIKE '%alert%' THEN 'data_pipeline'
                   WHEN lower(action_type) LIKE '%support%' OR lower(action_type) LIKE '%feedback%'
                     OR lower(action_type) LIKE '%intervention%' OR lower(action_type) LIKE '%leave%' THEN 'support'
                   WHEN lower(action_type) LIKE '%user%' OR lower(action_type) LIKE '%teacher%'
                     OR lower(action_type) LIKE '%student%' OR lower(action_type) LIKE '%analyst%'
                     OR lower(action_type) LIKE '%session%' OR lower(action_type) LIKE '%login%'
                     OR lower(action_type) LIKE '%password%' THEN 'identity'
                   ELSE COALESCE(NULLIF(category, ''), 'system') END,
               event_status = CASE
                   WHEN lower(action_type) LIKE '%failed%' OR lower(action_type) LIKE '%rejected%' THEN 'failed'
                   WHEN lower(action_type) LIKE '%started%' OR lower(action_type) LIKE '%running%' THEN 'running'
                   WHEN lower(action_type) LIKE '%queued%' THEN 'queued'
                   WHEN lower(action_type) LIKE '%completed%' OR lower(action_type) LIKE '%created%'
                     OR lower(action_type) LIKE '%trained%' OR lower(action_type) LIKE '%activated%' THEN 'completed'
                   ELSE COALESCE(NULLIF(event_status, ''), 'recorded') END,
               severity = CASE
                   WHEN lower(action_type) LIKE '%failed%' OR lower(action_type) LIKE '%rejected%' THEN 'high'
                   WHEN lower(action_type) LIKE '%deactivate%' OR lower(action_type) LIKE '%password%' THEN 'medium'
                   ELSE COALESCE(NULLIF(severity, ''), 'low') END
        """
    ))
    for statement in (
        "CREATE INDEX IF NOT EXISTS idx_audit_timestamp_id ON audit_trail(timestamp, id)",
        "CREATE INDEX IF NOT EXISTS idx_audit_category_status ON audit_trail(category, event_status)",
        "CREATE INDEX IF NOT EXISTS idx_audit_severity_timestamp ON audit_trail(severity, timestamp)",
        "CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_trail(entity_type, entity_id)",
        "CREATE INDEX IF NOT EXISTS idx_audit_job_id ON audit_trail(job_id)",
        "CREATE INDEX IF NOT EXISTS idx_audit_actor_user ON audit_trail(actor_user_id)",
    ):
        connection.execute(text(statement))


def _migration_018_department_catalog_governance(connection):
    """Make the existing department master catalog safely manageable."""

    columns = {
        "description": "TEXT",
        "is_active": "BOOLEAN NOT NULL DEFAULT 1",
        "updated_at": "TIMESTAMP",
        "created_by_user_id": "INTEGER",
        "updated_by_user_id": "INTEGER",
    }
    for name, ddl in columns.items():
        _add_column_if_missing(connection, "departments", name, ddl)

    # Reconcile legacy profile departments into the master catalog without
    # altering any existing user, student, teacher or analyst record.
    recorded_names = {
        str(row[0]).strip()
        for table in ("users", "students", "teachers", "analysts")
        for row in connection.execute(
            text(
                f"SELECT DISTINCT department FROM {table} "
                "WHERE department IS NOT NULL AND trim(department) <> ''"
            )
        )
        if str(row[0]).strip()
    }
    recorded_names.add('Administration')
    existing_names = {
        str(row[0]).strip().casefold()
        for row in connection.execute(text("SELECT dept_name FROM departments"))
    }
    existing_codes = {
        str(row[0]).strip().upper()
        for row in connection.execute(text("SELECT dept_code FROM departments"))
    }
    for name in sorted(recorded_names, key=str.casefold):
        if name.casefold() in existing_names:
            continue
        base = "".join(part[0] for part in name.split() if part).upper() or "DEPT"
        base = (base if len(base) >= 2 else name[:3].upper()).replace(" ", "-")[:12]
        code = base
        suffix = 2
        while code in existing_codes:
            code = f"{base[:10]}-{suffix}"
            suffix += 1
        connection.execute(
            text(
                "INSERT INTO departments "
                "(dept_code, dept_name, faculty, description, is_active) "
                "VALUES (:code, :name, 'Administration', "
                "'Imported from an existing persisted account profile.', 1)"
            ),
            {"code": code, "name": name},
        )
        existing_codes.add(code)
        existing_names.add(name.casefold())

    connection.execute(text("UPDATE departments SET is_active=COALESCE(is_active, 1)"))
    connection.execute(
        text(
            "CREATE INDEX IF NOT EXISTS idx_departments_active_name "
            "ON departments(is_active, dept_name)"
        )
    )


def _migration_019_course_and_class_section_governance(connection):
    """Make courses (subjects) and class sections safely manageable and department-aware."""

    columns = {
        "updated_at": "TIMESTAMP",
        "created_by_user_id": "INTEGER",
        "updated_by_user_id": "INTEGER",
    }
    for name, ddl in columns.items():
        _add_column_if_missing(connection, "courses", name, ddl)

    connection.execute(text(
        """
        CREATE TABLE IF NOT EXISTS class_sections (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            course_code VARCHAR(32) NOT NULL,
            semester_id VARCHAR(32) NOT NULL,
            section VARCHAR(16) NOT NULL,
            room VARCHAR(64),
            max_seats INTEGER,
            is_active BOOLEAN NOT NULL DEFAULT 1,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP,
            created_by_user_id INTEGER,
            updated_by_user_id INTEGER,
            FOREIGN KEY (course_code) REFERENCES courses(course_code) ON DELETE CASCADE,
            FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
            FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON DELETE SET NULL
        )
        """
    ))
    connection.execute(text(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_class_sections_unique "
        "ON class_sections(course_code, semester_id, section)"
    ))
    connection.execute(text(
        "CREATE INDEX IF NOT EXISTS idx_class_sections_active "
        "ON class_sections(is_active, course_code)"
    ))

    # Backfill: preserve every class section already implied by recorded
    # enrollments or teacher assignments so nothing already visible disappears.
    existing = {
        (str(row[0]), str(row[1]), str(row[2]))
        for row in connection.execute(
            text("SELECT course_code, semester_id, section FROM class_sections")
        )
    }
    recorded = connection.execute(text(
        """
        WITH recorded_sections AS (
            SELECT DISTINCT course_code, semester_id, section
              FROM student_enrollments
             WHERE section IS NOT NULL AND TRIM(section) <> ''
            UNION
            SELECT DISTINCT course_code, semester_id, section
              FROM teacher_class_assignments
             WHERE section IS NOT NULL AND TRIM(section) <> ''
        )
        SELECT course_code, semester_id, section FROM recorded_sections
        """
    )).fetchall()
    for course_code, semester_id, section in recorded:
        key = (str(course_code), str(semester_id), str(section))
        if key in existing:
            continue
        course_exists = connection.execute(
            text("SELECT 1 FROM courses WHERE course_code=:c"), {"c": course_code}
        ).fetchone()
        if not course_exists:
            continue
        connection.execute(text(
            """
            INSERT INTO class_sections (course_code, semester_id, section, is_active, created_at)
            VALUES (:course_code, :semester_id, :section, 1, CURRENT_TIMESTAMP)
            """
        ), {"course_code": course_code, "semester_id": semester_id, "section": section})
        existing.add(key)


MIGRATIONS = (
    ("001", "auth_lifecycle", _migration_001_auth_lifecycle),
    ("002", "core_data_entities", _migration_002_core_entities),
    ("003", "real_educational_data_ingestion", _migration_003_real_data_ingestion),
    ("004", "complete_ingestion_entity_tables", _migration_004_complete_ingestion_entity_tables),
    ("005", "genuine_storage_integration", _migration_005_storage_integration),
    ("006", "genuine_hadoop_streaming_mapreduce", _migration_006_genuine_mapreduce),
    ("007", "genuine_reproducible_ml_training", _migration_007_reproducible_ml_training),
    ("008", "genuine_predictions_and_academic_risk_alerts", _migration_008_genuine_predictions_and_alerts),
    ("009", "secure_role_account_profile_metadata", _migration_009_account_profile_metadata),
    ("010", "student_reference_catalogs", _migration_010_student_reference_catalogs),
    ("011", "dataset_provenance_and_versions", _migration_011_dataset_provenance_and_versions),
    ("012", "normalize_profile_dates", _migration_012_normalize_profile_dates),
    ("013", "persistent_login_rate_limits", _migration_013_persistent_login_rate_limits),
    ("014", "educational_event_ingestion", _migration_014_educational_event_ingestion),
    ("015", "anomaly_evidence_status", _migration_015_anomaly_evidence_status),
    ("016", "training_job_observability", _migration_016_training_observability),
    ("017", "detailed_audit_evidence", _migration_017_detailed_audit_evidence),
    ("018", "department_catalog_governance", _migration_018_department_catalog_governance),
    ("019", "course_and_class_section_governance", _migration_019_course_and_class_section_governance),
)


def _checksum(version, name):
    return hashlib.sha256(f"{version}:{name}".encode("utf-8")).hexdigest()


def _ensure_migration_table(connection):
    connection.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version VARCHAR(32) PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                checksum VARCHAR(64) NOT NULL,
                applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
    )


def upgrade_database():
    """Apply every pending additive migration in a transaction."""

    applied_now = []
    engine = get_engine()
    with engine.begin() as connection:
        _ensure_migration_table(connection)
        applied = {
            row.version: row.checksum
            for row in connection.execute(
                text("SELECT version, checksum FROM schema_migrations")
            )
        }

        for version, name, migration in MIGRATIONS:
            expected_checksum = _checksum(version, name)
            if version in applied:
                if applied[version] != expected_checksum:
                    raise RuntimeError(
                        f"Migration {version} checksum mismatch; refusing to continue"
                    )
                continue

            migration(connection)
            connection.execute(
                text(
                    "INSERT INTO schema_migrations (version, name, checksum) "
                    "VALUES (:version, :name, :checksum)"
                ),
                {
                    "version": version,
                    "name": name,
                    "checksum": expected_checksum,
                },
            )
            applied_now.append(version)
    return applied_now


def migration_status():
    engine = get_engine()
    with engine.begin() as connection:
        _ensure_migration_table(connection)
        applied = {
            row.version: row.applied_at
            for row in connection.execute(
                text("SELECT version, applied_at FROM schema_migrations")
            )
        }
    return [
        {
            "version": version,
            "name": name,
            "status": "applied" if version in applied else "pending",
            "applied_at": applied.get(version),
        }
        for version, name, _migration in MIGRATIONS
    ]
