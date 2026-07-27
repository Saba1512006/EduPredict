import os
import secrets
from pathlib import Path

from dotenv import load_dotenv


# Load machine-local backend configuration before Config class attributes are
# evaluated. Explicit process environment variables still take precedence.
load_dotenv(Path(__file__).resolve().parent / ".env", override=False)


def _as_bool(value, default=False):
    if value is None:
        return default
    return str(value).strip().lower() in {"1", "true", "yes", "on"}


def _as_int(value, default):
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def _as_float(value, default):
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


class Config:
    """Central configuration loaded from environment variables.

    Development uses a process-local random signing key when SECRET_KEY is not
    set. Production intentionally refuses that fallback so a restart cannot
    silently invalidate every active session.
    """

    APP_ENV = os.environ.get("APP_ENV", "development").strip().lower()
    IS_PRODUCTION = APP_ENV == "production"

    SECRET_KEY = os.environ.get("SECRET_KEY")
    if not SECRET_KEY:
        if IS_PRODUCTION:
            raise RuntimeError("SECRET_KEY is required when APP_ENV=production")
        SECRET_KEY = secrets.token_urlsafe(48)

    JWT_ALGORITHM = "HS256"
    JWT_EXPIRATION_MINUTES = _as_int(
        os.environ.get("JWT_EXPIRATION_MINUTES"), 60
    )
    JWT_ISSUER = os.environ.get("JWT_ISSUER", "edupredict-api")
    JWT_AUDIENCE = os.environ.get("JWT_AUDIENCE", "edupredict-web")

    LOGIN_RATE_LIMIT_MAX_FAILURES = max(
        2, _as_int(os.environ.get("LOGIN_RATE_LIMIT_MAX_FAILURES"), 5)
    )
    LOGIN_RATE_LIMIT_WINDOW_SECONDS = max(
        60, _as_int(os.environ.get("LOGIN_RATE_LIMIT_WINDOW_SECONDS"), 900)
    )
    LOGIN_LOCKOUT_SECONDS = max(
        60, _as_int(os.environ.get("LOGIN_LOCKOUT_SECONDS"), 900)
    )
    MAX_REALTIME_EVENTS_PER_REQUEST = min(
        1000, max(1, _as_int(os.environ.get("MAX_REALTIME_EVENTS_PER_REQUEST"), 100))
    )

    # Kept for compatibility with older code that may import this setting.
    JWT_EXPIRATION_HOURS = max(1, JWT_EXPIRATION_MINUTES // 60)

    HDFS_ENABLED = _as_bool(os.environ.get("HDFS_ENABLED"), False)
    HDFS_URL = os.environ.get("HDFS_URL", "http://localhost:9870").strip()
    HDFS_USER = os.environ.get("HDFS_USER", "").strip()
    HDFS_BASE_PATH = os.environ.get("HDFS_BASE_PATH", "/edupredict").strip()
    HDFS_TIMEOUT_SECONDS = max(
        1, _as_int(os.environ.get("HDFS_TIMEOUT_SECONDS"), 5)
    )
    HDFS_LOCAL_DEMO_ENABLED = _as_bool(
        os.environ.get("HDFS_LOCAL_DEMO_ENABLED"), False
    )
    HDFS_LOCAL_DEMO_PATH = os.environ.get(
        "HDFS_LOCAL_DEMO_PATH", "./local_hdfs_demo"
    ).strip()
    HDFS_HEALTH_CACHE_SECONDS = max(
        0, _as_int(os.environ.get("HDFS_HEALTH_CACHE_SECONDS"), 10)
    )
    MAX_STORAGE_UPLOAD_MB = max(
        1, _as_int(os.environ.get("MAX_STORAGE_UPLOAD_MB"), 25)
    )
    MAX_STORAGE_UPLOAD_BYTES = MAX_STORAGE_UPLOAD_MB * 1024 * 1024
    RUN_HDFS_INTEGRATION_TESTS = _as_bool(
        os.environ.get("RUN_HDFS_INTEGRATION_TESTS"), False
    )
    HADOOP_MAPREDUCE_ENABLED = _as_bool(
        os.environ.get("HADOOP_MAPREDUCE_ENABLED"), False
    )
    HADOOP_EXECUTABLE = os.environ.get("HADOOP_EXECUTABLE", "hadoop").strip()
    HADOOP_STREAMING_JAR = os.environ.get("HADOOP_STREAMING_JAR", "").strip()
    HADOOP_STREAMING_PYTHON = os.environ.get(
        "HADOOP_STREAMING_PYTHON", "python3"
    ).strip()
    HADOOP_CONF_DIR = os.environ.get("HADOOP_CONF_DIR", "").strip()
    HADOOP_YARN_URL = os.environ.get(
        "HADOOP_YARN_URL", "http://localhost:8088"
    ).strip().rstrip("/")
    HADOOP_YARN_TIMEOUT_SECONDS = max(
        1, _as_int(os.environ.get("HADOOP_YARN_TIMEOUT_SECONDS"), 5)
    )
    HADOOP_MAPREDUCE_BASE_PATH = os.environ.get(
        "HADOOP_MAPREDUCE_BASE_PATH", "/edupredict/processed/mapreduce"
    ).strip()
    MAPREDUCE_LOCAL_SIMULATION_ENABLED = _as_bool(
        os.environ.get("MAPREDUCE_LOCAL_SIMULATION_ENABLED"), False
    )
    MAPREDUCE_TIMEOUT_SECONDS = max(
        5, _as_int(os.environ.get("MAPREDUCE_TIMEOUT_SECONDS"), 300)
    )
    MAPREDUCE_OUTPUT_PREVIEW_ROWS = min(
        100, max(1, _as_int(os.environ.get("MAPREDUCE_OUTPUT_PREVIEW_ROWS"), 20))
    )
    MAPREDUCE_MAX_LOG_CHARS = max(
        1000, _as_int(os.environ.get("MAPREDUCE_MAX_LOG_CHARS"), 12000)
    )
    RUN_HADOOP_STREAMING_INTEGRATION_TESTS = _as_bool(
        os.environ.get("RUN_HADOOP_STREAMING_INTEGRATION_TESTS"), False
    )
    ML_TRAINING_RANDOM_STATE = _as_int(
        os.environ.get("ML_TRAINING_RANDOM_STATE"), 42
    )
    ML_TRAINING_TEST_SIZE = min(
        0.4, max(0.1, _as_float(os.environ.get("ML_TRAINING_TEST_SIZE"), 0.2))
    )
    ML_TRAINING_MIN_ROWS = max(
        10, _as_int(os.environ.get("ML_TRAINING_MIN_ROWS"), 30)
    )
    ML_TRAINING_RECOMMENDED_ROWS = max(
        ML_TRAINING_MIN_ROWS,
        _as_int(os.environ.get("ML_TRAINING_RECOMMENDED_ROWS"), 200),
    )
    ML_TRAINING_CV_FOLDS = min(
        5, max(2, _as_int(os.environ.get("ML_TRAINING_CV_FOLDS"), 5))
    )
    ML_TRAINING_N_ESTIMATORS = max(
        10, _as_int(os.environ.get("ML_TRAINING_N_ESTIMATORS"), 200)
    )
    ML_MODEL_BASE_PATH = os.environ.get(
        "ML_MODEL_BASE_PATH", "/edupredict/models/training"
    ).strip()
    PREDICTION_MEDIUM_RISK_THRESHOLD = min(
        0.95,
        max(0.01, _as_float(os.environ.get("PREDICTION_MEDIUM_RISK_THRESHOLD"), 0.35)),
    )
    PREDICTION_HIGH_RISK_THRESHOLD = min(
        0.99,
        max(
            PREDICTION_MEDIUM_RISK_THRESHOLD + 0.01,
            _as_float(os.environ.get("PREDICTION_HIGH_RISK_THRESHOLD"), 0.65),
        ),
    )
    PREDICTION_ALERT_THRESHOLD = min(
        0.99,
        max(
            PREDICTION_HIGH_RISK_THRESHOLD,
            _as_float(os.environ.get("PREDICTION_ALERT_THRESHOLD"), 0.65),
        ),
    )
    PREDICTION_ALERT_SUPPRESSION_HOURS = max(
        1, _as_int(os.environ.get("PREDICTION_ALERT_SUPPRESSION_HOURS"), 24)
    )
    PREDICTION_HISTORY_LIMIT = min(
        5000, max(1, _as_int(os.environ.get("PREDICTION_HISTORY_LIMIT"), 1000))
    )
    PREDICTION_BATCH_MAX_ROWS = max(
        1, _as_int(os.environ.get("PREDICTION_BATCH_MAX_ROWS"), 50000)
    )
    DASHBOARD_POLL_SECONDS = min(
        120, max(5, _as_int(os.environ.get("DASHBOARD_POLL_SECONDS"), 15))
    )
    DASHBOARD_EVENT_LIMIT = min(
        200, max(1, _as_int(os.environ.get("DASHBOARD_EVENT_LIMIT"), 50))
    )
    DASHBOARD_EVENT_INITIAL_LOOKBACK_SECONDS = min(
        86400,
        max(5, _as_int(os.environ.get("DASHBOARD_EVENT_INITIAL_LOOKBACK_SECONDS"), 60)),
    )
    DASHBOARD_EVENT_CURSOR_OVERLAP_SECONDS = min(
        10,
        max(1, _as_int(os.environ.get("DASHBOARD_EVENT_CURSOR_OVERLAP_SECONDS"), 2)),
    )
    MAX_PROFILE_PHOTO_MB = min(
        5, max(1, _as_int(os.environ.get("MAX_PROFILE_PHOTO_MB"), 2))
    )
    MAX_PROFILE_PHOTO_BYTES = MAX_PROFILE_PHOTO_MB * 1024 * 1024
    MAX_ACCOUNT_IMPORT_MB = max(
        1, _as_int(os.environ.get("MAX_ACCOUNT_IMPORT_MB"), 5)
    )
    MAX_ACCOUNT_IMPORT_BYTES = MAX_ACCOUNT_IMPORT_MB * 1024 * 1024
    MAX_ACCOUNT_IMPORT_ROWS = max(
        1, _as_int(os.environ.get("MAX_ACCOUNT_IMPORT_ROWS"), 10000)
    )
    KAFKA_URL = os.environ.get("KAFKA_URL")
    KAFKA_ENABLED = _as_bool(os.environ.get("KAFKA_ENABLED"), False)
    SPARK_URL = os.environ.get("SPARK_URL")
    SPARK_ENABLED = _as_bool(os.environ.get("SPARK_ENABLED"), False)
    LOCAL_AUDIT_LOG_PATH = os.environ.get("LOCAL_AUDIT_LOG_PATH", "audit_logs.json")

    DATABASE_PATH = os.environ.get("DATABASE_PATH", "edupredict.db")
    DATABASE_URL = os.environ.get("DATABASE_URL")
    DATABASE_ECHO = _as_bool(os.environ.get("DATABASE_ECHO"), False)

    MAX_DATASET_UPLOAD_MB = max(
        1, _as_int(os.environ.get("MAX_DATASET_UPLOAD_MB"), 10)
    )
    MAX_DATASET_UPLOAD_BYTES = MAX_DATASET_UPLOAD_MB * 1024 * 1024
    MAX_DATASET_ROWS = max(
        1, _as_int(os.environ.get("MAX_DATASET_ROWS"), 50000)
    )
    INGESTION_PREVIEW_ROWS = min(
        100, max(1, _as_int(os.environ.get("INGESTION_PREVIEW_ROWS"), 20))
    )
    MAX_DATASET_BATCH_FILES = min(
        25, max(1, _as_int(os.environ.get("MAX_DATASET_BATCH_FILES"), 10))
    )
    MIN_STUDENT_AGE = max(
        1, _as_int(os.environ.get("MIN_STUDENT_AGE"), 10)
    )
    MAX_STUDENT_AGE = max(
        MIN_STUDENT_AGE, _as_int(os.environ.get("MAX_STUDENT_AGE"), 100)
    )
    # Allow multipart framing overhead while the ingestion service enforces the
    # exact file-byte limit above.
    MAX_CONTENT_LENGTH = max(
        MAX_DATASET_UPLOAD_BYTES, MAX_STORAGE_UPLOAD_BYTES, MAX_ACCOUNT_IMPORT_BYTES
    ) + (1024 * 1024)

    AUTO_SEED_DEMO_DATA = _as_bool(
        os.environ.get("AUTO_SEED_DEMO_DATA"), False
    )

    # These are explicitly development-only demo accounts. Deployments should
    # override every password through environment variables before seeding.
    DEMO_ADMIN_EMAIL = os.environ.get(
        "DEMO_ADMIN_EMAIL", "admin@edupredict.com"
    )
    DEMO_ADMIN_PASSWORD = os.environ.get("DEMO_ADMIN_PASSWORD", "Admin@123")
    DEMO_TEACHER_EMAIL = os.environ.get(
        "DEMO_TEACHER_EMAIL", "teacher@edupredict.com"
    )
    DEMO_TEACHER_PASSWORD = os.environ.get(
        "DEMO_TEACHER_PASSWORD", "Teacher@123"
    )
    DEMO_STUDENT_EMAIL = os.environ.get(
        "DEMO_STUDENT_EMAIL", "student@edupredict.com"
    )
    DEMO_STUDENT_PASSWORD = os.environ.get(
        "DEMO_STUDENT_PASSWORD", "Student@123"
    )
    DEMO_ANALYST_EMAIL = os.environ.get(
        "DEMO_ANALYST_EMAIL", "analyst@edupredict.com"
    )
    DEMO_ANALYST_PASSWORD = os.environ.get(
        "DEMO_ANALYST_PASSWORD", "Analyst@123"
    )

    CORS_ORIGINS = [
        origin.strip()
        for origin in os.environ.get(
            "CORS_ORIGINS",
            (
                "http://localhost:3000,http://127.0.0.1:3000,"
                "http://localhost:5173,http://127.0.0.1:5173"
            )
        ).split(",")
        if origin.strip()
    ]

    @classmethod
    def get_database_url(cls):
        if cls.DATABASE_URL:
            return cls.DATABASE_URL

        path = Path(cls.DATABASE_PATH).expanduser()
        if not path.is_absolute():
            path = path.resolve()
        return f"sqlite+pysqlite:///{path.as_posix()}"

    @classmethod
    def get_sqlite_path(cls):
        """Return the SQLite path used by the legacy route layer.

        The existing application contains SQLite-specific SQL in many feature
        routes. DATABASE_URL accepts SQLite URLs now; a full PostgreSQL switch
        is deliberately rejected until those legacy queries are ported.
        """

        if not cls.DATABASE_URL:
            return cls.DATABASE_PATH

        prefixes = ("sqlite+pysqlite:///", "sqlite:///")
        for prefix in prefixes:
            if cls.DATABASE_URL.startswith(prefix):
                raw_path = cls.DATABASE_URL[len(prefix):]
                return raw_path or cls.DATABASE_PATH

        raise RuntimeError(
            "The current feature route layer requires SQLite. Use a sqlite:/// "
            "DATABASE_URL or DATABASE_PATH until the remaining legacy queries "
            "are ported to SQLAlchemy."
        )
