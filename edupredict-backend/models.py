from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import declarative_base


Base = declarative_base()


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    email = Column(String(255), nullable=False, unique=True)
    password_hash = Column(Text, nullable=False)
    name = Column(String(255), nullable=False)
    role = Column(String(50), nullable=False, index=True)
    department = Column(String(255))
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())
    updated_at = Column(DateTime)
    is_active = Column(Boolean, nullable=False, default=True, server_default="1", index=True)
    token_version = Column(Integer, nullable=False, default=0, server_default="0")
    last_login_at = Column(DateTime)
    login_count = Column(Integer, nullable=False, default=0, server_default="0")
    contact_number = Column(String(32))
    start_date = Column(Date)
    notification_preferences_json = Column(Text)
    profile_notes = Column(Text)
    status_reason = Column(Text)
    created_by_user_id = Column(Integer)
    updated_by_user_id = Column(Integer)


class Student(Base):
    __tablename__ = "students"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    student_id = Column(String(64), nullable=False, unique=True)
    name = Column(String(255), nullable=False)
    email = Column(String(255), nullable=False, unique=True)
    gender = Column(String(32))
    age = Column(Integer)
    department = Column(String(255), index=True)
    semester = Column(String(64), index=True)
    attendance = Column(Integer)
    gpa = Column(Float)
    lms_logins = Column(Integer)
    study_hours = Column(Integer)
    status = Column(String(32), nullable=False, server_default="Active", index=True)
    photo_url = Column(Text)
    enrollment_date = Column(Date)
    batch = Column(String(64))
    guardian_contact = Column(String(32))
    performance_notes = Column(Text)
    extracurriculars = Column(Text)
    updated_at = Column(DateTime)


class StudentSemesterLevel(Base):
    __tablename__ = "student_semester_levels"

    code = Column(String(32), primary_key=True)
    label = Column(String(64), nullable=False, unique=True)
    sort_order = Column(Integer, nullable=False, unique=True)
    is_active = Column(Boolean, nullable=False, default=True, server_default="1")
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())
    updated_at = Column(DateTime)


class StudentProfileStatus(Base):
    __tablename__ = "student_profile_statuses"

    code = Column(String(32), primary_key=True)
    label = Column(String(64), nullable=False, unique=True)
    description = Column(String(255), nullable=False)
    counts_as_current = Column(Boolean, nullable=False, default=False, server_default="0")
    is_active = Column(Boolean, nullable=False, default=True, server_default="1")
    sort_order = Column(Integer, nullable=False, unique=True)
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())
    updated_at = Column(DateTime)


class ModelVersion(Base):
    __tablename__ = "model_versions"

    id = Column(Integer, primary_key=True)
    version_id = Column(String(64), nullable=False, unique=True)
    accuracy = Column(Float, nullable=False)
    precision = Column(Float, nullable=False)
    recall = Column(Float, nullable=False)
    f1_score = Column(Float, nullable=False)
    trained_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())
    is_active = Column(Boolean, nullable=False, server_default="0", index=True)
    dataset_id = Column(Integer, ForeignKey("datasets.id", ondelete="SET NULL"))
    requested_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))
    model_name = Column(String(255))
    algorithm = Column(String(128))
    target_column = Column(String(64))
    features_json = Column(Text)
    parameters_json = Column(Text)
    metrics_json = Column(Text)
    confusion_matrix_json = Column(Text)
    classification_report_json = Column(Text)
    feature_importance_json = Column(Text)
    class_labels_json = Column(Text)
    roc_auc = Column(Float)
    train_row_count = Column(Integer)
    test_row_count = Column(Integer)
    total_row_count = Column(Integer)
    dataset_checksum = Column(String(128))
    random_state = Column(Integer)
    test_size = Column(Float)
    artifact_storage_backend = Column(String(32))
    artifact_storage_path = Column(Text)
    preprocessor_storage_path = Column(Text)
    metadata_storage_path = Column(Text)
    artifact_checksum = Column(String(128))
    preprocessor_checksum = Column(String(128))
    artifact_size_bytes = Column(Integer)
    library_versions_json = Column(Text)
    evidence_status = Column(
        String(32), nullable=False, default="legacy_unverified", server_default="legacy_unverified"
    )


class AcademicRecord(Base):
    __tablename__ = "academic_records"
    __table_args__ = (
        UniqueConstraint(
            "student_id", "course_code", "term", name="uq_academic_student_course_term"
        ),
        CheckConstraint("credit_hours >= 0", name="ck_academic_credit_hours_nonnegative"),
        Index("idx_academic_student_term", "student_id", "term"),
    )

    id = Column(Integer, primary_key=True)
    student_id = Column(
        String(64), ForeignKey("students.student_id", ondelete="CASCADE"), nullable=False
    )
    course_code = Column(String(64), nullable=False)
    term = Column(String(64), nullable=False)
    credit_hours = Column(Float, nullable=False, server_default="0")
    marks = Column(Float)
    grade = Column(String(8))
    grade_points = Column(Float)
    recorded_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())
    updated_at = Column(DateTime)


class LmsActivityRecord(Base):
    __tablename__ = "lms_activity_records"
    __table_args__ = (
        UniqueConstraint("student_id", "activity_date", name="uq_lms_student_date"),
        Index("idx_lms_activity_date", "activity_date"),
    )

    id = Column(Integer, primary_key=True)
    student_id = Column(
        String(64), ForeignKey("students.student_id", ondelete="CASCADE"), nullable=False
    )
    activity_date = Column(Date, nullable=False)
    login_count = Column(Integer, nullable=False, server_default="0")
    click_count = Column(Integer, nullable=False, server_default="0")
    minutes_active = Column(Integer, nullable=False, server_default="0")
    assignments_submitted = Column(Integer, nullable=False, server_default="0")
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())
    updated_at = Column(DateTime)


class Dataset(Base):
    __tablename__ = "datasets"
    __table_args__ = (
        UniqueConstraint("name", "version", name="uq_dataset_name_version"),
        Index("idx_datasets_status", "status"),
        Index("idx_datasets_version_group", "version_group_key", "version_number"),
    )

    id = Column(Integer, primary_key=True)
    name = Column(String(255), nullable=False)
    version = Column(String(64), nullable=False)
    version_group_key = Column(String(255))
    version_number = Column(Integer, nullable=False, default=1, server_default="1")
    previous_dataset_id = Column(Integer, ForeignKey("datasets.id", ondelete="SET NULL"))
    change_log = Column(Text)
    source_type = Column(String(64), nullable=False)
    storage_uri = Column(Text, nullable=False)
    checksum = Column(String(128))
    original_filename = Column(String(255))
    safe_filename = Column(String(255))
    file_size_bytes = Column(Integer)
    schema_json = Column(Text)
    row_count = Column(Integer)
    total_rows = Column(Integer, nullable=False, default=0, server_default="0")
    valid_rows = Column(Integer, nullable=False, default=0, server_default="0")
    invalid_rows = Column(Integer, nullable=False, default=0, server_default="0")
    duplicate_rows = Column(Integer, nullable=False, default=0, server_default="0")
    existing_record_conflicts = Column(
        Integer, nullable=False, default=0, server_default="0"
    )
    validation_summary_json = Column(Text)
    status = Column(String(32), nullable=False, server_default="registered")
    created_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())
    validated_at = Column(DateTime)
    completed_at = Column(DateTime)
    updated_at = Column(DateTime)
    storage_backend = Column(String(32))
    storage_status = Column(
        String(32), nullable=False, default="pending", server_default="pending"
    )
    raw_storage_path = Column(Text)
    validated_storage_path = Column(Text)
    rejected_storage_path = Column(Text)
    metadata_storage_path = Column(Text)
    source_checksum = Column(String(128))
    validated_checksum = Column(String(128))
    stored_size_bytes = Column(Integer)
    storage_error = Column(Text)
    storage_attempted_at = Column(DateTime)
    stored_at = Column(DateTime)
    integrity_status = Column(
        String(32), nullable=False, default="unverified", server_default="unverified"
    )


class DatasetArtifactPayload(Base):
    """Database staging copy used only to make external-storage retry reliable."""

    __tablename__ = "dataset_artifact_payloads"
    __table_args__ = (Index("idx_dataset_artifact_dataset", "dataset_id"),)

    id = Column(Integer, primary_key=True)
    dataset_id = Column(
        Integer,
        ForeignKey("datasets.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    original_csv_blob = Column(LargeBinary, nullable=False)
    source_checksum = Column(String(128), nullable=False)
    source_size_bytes = Column(Integer, nullable=False)
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())
    updated_at = Column(DateTime)


class IngestionJob(Base):
    __tablename__ = "ingestion_jobs"
    __table_args__ = (Index("idx_ingestion_status_created", "status", "created_at"),)

    id = Column(Integer, primary_key=True)
    job_key = Column(String(64), nullable=False, unique=True)
    dataset_id = Column(Integer, ForeignKey("datasets.id", ondelete="SET NULL"))
    requested_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))
    source_uri = Column(Text, nullable=False)
    source_type = Column(String(64), nullable=False)
    original_filename = Column(String(255))
    safe_filename = Column(String(255))
    checksum = Column(String(128), index=True)
    file_size_bytes = Column(Integer)
    status = Column(String(32), nullable=False, server_default="queued")
    rows_received = Column(Integer, nullable=False, server_default="0")
    rows_accepted = Column(Integer, nullable=False, server_default="0")
    rows_rejected = Column(Integer, nullable=False, server_default="0")
    duplicate_rows = Column(Integer, nullable=False, default=0, server_default="0")
    existing_record_conflicts = Column(
        Integer, nullable=False, default=0, server_default="0"
    )
    validation_summary_json = Column(Text)
    result_summary_json = Column(Text)
    error_message = Column(Text)
    failure_reason = Column(Text)
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())
    started_at = Column(DateTime)
    validated_at = Column(DateTime)
    completed_at = Column(DateTime)
    updated_at = Column(DateTime)


class StagedIngestionRow(Base):
    __tablename__ = "ingestion_staged_rows"
    __table_args__ = (
        UniqueConstraint("ingestion_job_id", "row_number", name="uq_staged_job_row"),
        Index("idx_staged_job_student", "ingestion_job_id", "student_id"),
    )

    id = Column(Integer, primary_key=True)
    ingestion_job_id = Column(
        Integer, ForeignKey("ingestion_jobs.id", ondelete="CASCADE"), nullable=False
    )
    row_number = Column(Integer, nullable=False)
    student_id = Column(String(64), nullable=False)
    normalized_data_json = Column(Text, nullable=False)
    existing_record_conflict = Column(
        Boolean, nullable=False, default=False, server_default="0"
    )
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())


class RejectedIngestionRow(Base):
    __tablename__ = "ingestion_rejected_rows"
    __table_args__ = (
        UniqueConstraint("ingestion_job_id", "row_number", name="uq_rejected_job_row"),
        Index("idx_rejected_job_row", "ingestion_job_id", "row_number"),
    )

    id = Column(Integer, primary_key=True)
    ingestion_job_id = Column(
        Integer, ForeignKey("ingestion_jobs.id", ondelete="CASCADE"), nullable=False
    )
    row_number = Column(Integer, nullable=False)
    student_id = Column(String(64))
    row_data_json = Column(Text, nullable=False)
    error_codes_json = Column(Text, nullable=False)
    reasons_json = Column(Text, nullable=False)
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())


class IngestionAcademicRecord(Base):
    __tablename__ = "ingestion_academic_records"
    __table_args__ = (
        UniqueConstraint("ingestion_job_id", "row_number", name="uq_ingest_academic_job_row"),
        Index("idx_ingest_academic_student", "student_id", "created_at"),
    )

    id = Column(Integer, primary_key=True)
    ingestion_job_id = Column(Integer, ForeignKey("ingestion_jobs.id", ondelete="CASCADE"), nullable=False)
    dataset_id = Column(Integer, ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False)
    student_id = Column(String(64), ForeignKey("students.student_id", ondelete="CASCADE"), nullable=False)
    row_number = Column(Integer, nullable=False)
    course = Column(String(255), nullable=False)
    semester = Column(String(64), nullable=False)
    previous_score = Column(Float)
    current_score = Column(Float)
    failed_subjects = Column(Integer)
    assignment_completion_rate = Column(Float)
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())


class IngestionAttendanceRecord(Base):
    __tablename__ = "ingestion_attendance_records"
    __table_args__ = (
        UniqueConstraint("ingestion_job_id", "row_number", name="uq_ingest_attendance_job_row"),
        Index("idx_ingest_attendance_student", "student_id", "created_at"),
    )

    id = Column(Integer, primary_key=True)
    ingestion_job_id = Column(Integer, ForeignKey("ingestion_jobs.id", ondelete="CASCADE"), nullable=False)
    dataset_id = Column(Integer, ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False)
    student_id = Column(String(64), ForeignKey("students.student_id", ondelete="CASCADE"), nullable=False)
    row_number = Column(Integer, nullable=False)
    attendance_percentage = Column(Float)
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())


class IngestionLmsActivityRecord(Base):
    __tablename__ = "ingestion_lms_activity_records"
    __table_args__ = (
        UniqueConstraint("ingestion_job_id", "row_number", name="uq_ingest_lms_job_row"),
        Index("idx_ingest_lms_student", "student_id", "created_at"),
    )

    id = Column(Integer, primary_key=True)
    ingestion_job_id = Column(Integer, ForeignKey("ingestion_jobs.id", ondelete="CASCADE"), nullable=False)
    dataset_id = Column(Integer, ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False)
    student_id = Column(String(64), ForeignKey("students.student_id", ondelete="CASCADE"), nullable=False)
    row_number = Column(Integer, nullable=False)
    lms_login_frequency = Column(Integer)
    average_session_duration = Column(Float)
    engagement_score = Column(Float)
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())


class IngestionOutcomeRecord(Base):
    __tablename__ = "ingestion_outcome_records"
    __table_args__ = (
        UniqueConstraint("ingestion_job_id", "row_number", name="uq_ingest_outcome_job_row"),
        Index("idx_ingest_outcome_student", "student_id", "created_at"),
    )

    id = Column(Integer, primary_key=True)
    ingestion_job_id = Column(Integer, ForeignKey("ingestion_jobs.id", ondelete="CASCADE"), nullable=False)
    dataset_id = Column(Integer, ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False)
    student_id = Column(String(64), ForeignKey("students.student_id", ondelete="CASCADE"), nullable=False)
    row_number = Column(Integer, nullable=False)
    financial_support = Column(Boolean)
    dropout_status = Column(String(32))
    retention_status = Column(String(32))
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())


class AuditTrail(Base):
    __tablename__ = "audit_trail"

    id = Column(Integer, primary_key=True)
    timestamp = Column(DateTime, nullable=False, server_default=func.current_timestamp())
    user_email = Column(String(255), nullable=False)
    action_type = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    ip_address = Column(String(64))
    actor_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), index=True)
    actor_role = Column(String(50), index=True)
    category = Column(String(32), nullable=False, server_default="system", index=True)
    event_status = Column(String(32), nullable=False, server_default="recorded", index=True)
    severity = Column(String(16), nullable=False, server_default="low", index=True)
    entity_type = Column(String(64), index=True)
    entity_id = Column(String(128), index=True)
    entity_name = Column(String(255))
    job_id = Column(String(128), index=True)
    metadata_json = Column(Text)
    changed_fields_json = Column(Text)
    user_agent = Column(String(512))

class EducationalEvent(Base):
    """Authenticated near-real-time educational event and processing evidence."""

    __tablename__ = "educational_events"
    __table_args__ = (
        Index("idx_educational_events_type_received", "event_type", "received_at"),
        Index("idx_educational_events_status_received", "status", "received_at"),
    )

    id = Column(Integer, primary_key=True)
    event_key = Column(String(128), nullable=False, unique=True)
    event_type = Column(String(64), nullable=False)
    source = Column(String(128), nullable=False)
    payload_json = Column(Text, nullable=False)
    status = Column(String(32), nullable=False, server_default="received")
    error_message = Column(Text)
    received_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))
    received_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())
    processed_at = Column(DateTime)




class MapReduceJob(Base):
    """Phase 7 job record backed by the existing legacy hadoop_jobs table."""

    __tablename__ = "hadoop_jobs"
    __table_args__ = (
        Index("idx_mapreduce_status_started", "status", "started_at"),
        Index("idx_mapreduce_dataset", "dataset_id"),
        Index("idx_mapreduce_requester", "requested_by_user_id"),
    )

    id = Column(Integer, primary_key=True)
    job_id = Column(String(96), nullable=False, unique=True)
    name = Column(String(255), nullable=False)
    status = Column(String(32), nullable=False, server_default="queued")
    started_at = Column(DateTime, server_default=func.current_timestamp())
    duration = Column(Text)
    error_log = Column(Text)
    dataset_id = Column(Integer, ForeignKey("datasets.id", ondelete="SET NULL"))
    requested_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))
    job_type = Column(String(64), nullable=False, server_default="student_engagement")
    requested_mode = Column(String(32), nullable=False, server_default="auto")
    execution_mode = Column(String(32), nullable=False, server_default="legacy_unverified")
    backend_label = Column(String(128))
    input_path = Column(Text)
    output_path = Column(Text)
    command_json = Column(Text)
    stdout_log = Column(Text)
    stderr_log = Column(Text)
    output_preview_json = Column(Text)
    result_summary_json = Column(Text)
    queued_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())
    completed_at = Column(DateTime)
    updated_at = Column(DateTime)
    return_code = Column(Integer)
    input_record_count = Column(Integer, nullable=False, default=0, server_default="0")
    output_record_count = Column(Integer, nullable=False, default=0, server_default="0")
    malformed_record_count = Column(Integer, nullable=False, default=0, server_default="0")
    attempt_number = Column(Integer, nullable=False, default=1, server_default="1")
    retry_of_job_id = Column(String(96))
    verified_execution = Column(Boolean, nullable=False, default=False, server_default="0")


class TrainingJob(Base):
    __tablename__ = "training_jobs"
    __table_args__ = (Index("idx_training_status_created", "status", "created_at"),)

    id = Column(Integer, primary_key=True)
    job_key = Column(String(64), nullable=False, unique=True)
    dataset_id = Column(Integer, ForeignKey("datasets.id", ondelete="SET NULL"))
    model_version_id = Column(
        Integer, ForeignKey("model_versions.id", ondelete="SET NULL")
    )
    requested_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))
    algorithm = Column(String(128), nullable=False)
    parameters_json = Column(Text)
    metrics_json = Column(Text)
    status = Column(String(32), nullable=False, server_default="queued")
    error_message = Column(Text)
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())
    started_at = Column(DateTime)
    completed_at = Column(DateTime)
    target_column = Column(String(64))
    features_json = Column(Text)
    dataset_checksum = Column(String(128))
    random_state = Column(Integer)
    test_size = Column(Float)
    row_count = Column(Integer)
    class_distribution_json = Column(Text)
    library_versions_json = Column(Text)
    artifact_storage_path = Column(Text)
    artifact_checksum = Column(String(128))
    updated_at = Column(DateTime)
    stage = Column(String(64))
    progress_current = Column(Integer, nullable=False, default=0, server_default="0")
    progress_total = Column(Integer, nullable=False, default=6, server_default="6")
    heartbeat_at = Column(DateTime)
    failure_code = Column(String(64))
    failure_details_json = Column(Text)
    training_strategy = Column(String(64), nullable=False, default="baseline", server_default="baseline")


class Prediction(Base):
    __tablename__ = "predictions"
    __table_args__ = (
        UniqueConstraint(
            "student_id", "model_version_id", "prediction_key", name="uq_prediction_key"
        ),
        Index("idx_predictions_student_created", "student_id", "created_at"),
        Index("idx_predictions_risk", "risk_level"),
    )

    id = Column(Integer, primary_key=True)
    prediction_key = Column(String(64), nullable=False)
    student_id = Column(
        String(64), ForeignKey("students.student_id", ondelete="CASCADE"), nullable=False
    )
    model_version_id = Column(
        Integer, ForeignKey("model_versions.id", ondelete="RESTRICT"), nullable=False
    )
    dataset_id = Column(Integer, ForeignKey("datasets.id", ondelete="SET NULL"))
    requested_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))
    batch_key = Column(String(64), index=True)
    prediction_type = Column(String(32), nullable=False, default="single", server_default="single")
    predicted_class = Column(Integer)
    predicted_label = Column(String(64))
    dropout_probability = Column(Float, nullable=False)
    retention_probability = Column(Float)
    risk_score = Column(Float)
    predicted_gpa = Column(Float)
    risk_level = Column(String(32), nullable=False)
    target_column = Column(String(64))
    input_source = Column(String(64))
    disclaimer = Column(Text)
    feature_snapshot_json = Column(Text)
    explanation_json = Column(Text)
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())


class RiskAlert(Base):
    __tablename__ = "risk_alerts"
    __table_args__ = (
        Index("idx_risk_alert_status_severity", "status", "severity"),
        Index("idx_risk_alert_student", "student_id"),
    )

    id = Column(Integer, primary_key=True)
    alert_key = Column(String(64), unique=True)
    suppression_key = Column(String(255), index=True)
    prediction_id = Column(Integer, ForeignKey("predictions.id", ondelete="SET NULL"))
    student_id = Column(
        String(64), ForeignKey("students.student_id", ondelete="CASCADE"), nullable=False
    )
    severity = Column(String(32), nullable=False)
    reason = Column(Text, nullable=False)
    status = Column(String(32), nullable=False, server_default="open")
    assigned_to_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))
    recipient_role = Column(String(50))
    recipient_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))
    read_at = Column(DateTime)
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())
    resolved_at = Column(DateTime)
    resolution_note = Column(Text)
    suppression_until = Column(DateTime)
    updated_at = Column(DateTime)


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (Index("idx_notifications_user_read", "user_id", "read_at"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    category = Column(String(64), nullable=False)
    title = Column(String(255), nullable=False)
    body = Column(Text, nullable=False)
    action_url = Column(Text)
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())
    read_at = Column(DateTime)


class SupportRequest(Base):
    __tablename__ = "support_requests"
    __table_args__ = (Index("idx_support_status_created", "status", "created_at"),)

    id = Column(Integer, primary_key=True)
    ticket_key = Column(String(64), nullable=False, unique=True)
    opened_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))
    assigned_to_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"))
    subject = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    priority = Column(String(32), nullable=False, server_default="normal")
    status = Column(String(32), nullable=False, server_default="open")
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())
    updated_at = Column(DateTime)
    closed_at = Column(DateTime)


CORE_ENTITY_TABLE_NAMES = {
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
    "model_versions",
    "training_jobs",
    "predictions",
    "risk_alerts",
    "notifications",
    "audit_trail",
    "support_requests",
}
