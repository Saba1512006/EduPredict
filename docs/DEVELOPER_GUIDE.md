# EduPredict Developer Guide

## Non-negotiable data-evidence policy

Do not add mock API responses, hardcoded dashboard counts, fake progress, fabricated notifications, sample user records or silent fallback success. `AUTO_SEED_DEMO_DATA` and `HDFS_LOCAL_DEMO_ENABLED` default to `false`. If a dependency is unavailable, return its honest disabled/unavailable state. Synthetic CSV fixtures may exist only under isolated test/sample directories and must never be inserted into the real application database automatically.

## Phase 5 architecture

`ingestion_service.py` is the single ingestion implementation. Flask routes
perform JWT/RBAC and translate service errors; the service owns parsing,
normalization, staging, transaction handling, history and rejected exports.
Frontend requests use the central Axios client through `ingestionService.js`.

Migration `003 real_educational_data_ingestion` additively extends the Phase 4
`datasets` and `ingestion_jobs` tables. Migration `004
complete_ingestion_entity_tables` independently creates/verifies the staging,
rejection, academic, attendance, LMS and outcome tables. Migration 004 is an
additive repair for a development auto-reload race that marked 003 applied before
the complete model metadata was visible. Never edit migrations 001–004 after
they are applied; create a new numbered migration.

The legacy `attendance_records` table represents individual course sessions.
CSV `attendance_percentage` is therefore saved exactly in
`ingestion_attendance_records`; no fake Present/Absent session is synthesized.
The same principle applies to the immutable Phase 5 academic/LMS/outcome facts.

## Commands

```powershell
cd edupredict-backend
python manage.py db status
python manage.py db upgrade
python -m py_compile config.py models.py migration_runner.py ingestion_service.py routes.py main.py
python -m unittest test_ingestion.py -v
python -m unittest discover -p "test_*.py" -v

cd ..\edupredict-frontend
npm run build
```

Tests set a temporary `DATABASE_PATH`, remove only their own temporary database,
and clean fixture rows between cases. They must never point at `edupredict.db`.

## Configuration

- `MAX_DATASET_UPLOAD_MB=10`
- `MAX_DATASET_ROWS=50000`
- `INGESTION_PREVIEW_ROWS=20`
- `MIN_STUDENT_AGE=10`
- `MAX_STUDENT_AGE=100`

Flask also sets a multipart request ceiling. The service independently enforces
the exact file-byte and row limits so tests and nonstandard clients follow the
same contract.

## Phase 6 storage development

Migration `005 genuine_storage_integration` additively extends `datasets` and
creates `dataset_artifact_payloads`. Never edit migrations 001–005 after they
are applied; back up before each future migration.

Adapter selection and path rules live in `storage/`; routes must call
`get_storage()` and never instantiate `InsecureClient`. HDFS wins when enabled.
Local Demo Storage is selected only when HDFS is disabled and the demo adapter
is explicitly enabled. A failed HDFS connection never silently falls back.

Configuration is `HDFS_ENABLED`, `HDFS_URL`, `HDFS_USER`, `HDFS_BASE_PATH`,
`HDFS_TIMEOUT_SECONDS`, `HDFS_LOCAL_DEMO_ENABLED`, `HDFS_LOCAL_DEMO_PATH`,
`HDFS_HEALTH_CACHE_SECONDS`, `MAX_STORAGE_UPLOAD_MB`, and
`RUN_HDFS_INTEGRATION_TESTS`.

Normal tests use temporary databases/filesystems and require no Hadoop:

```powershell
python -m unittest test_storage.py -v
python -m unittest discover -p "test_*.py" -v
```

The real integration test is opt-in and restricted to a unique path under
`/edupredict/validated/integration-tests`. See `HADOOP_SETUP.md`. The frontend
has no test framework; production compilation and live browser verification are
used instead.

## Phase 7 MapReduce development

`mapreduce/engagement_mapper.py` and `mapreduce/engagement_reducer.py` are
standalone stream programs. Keep them independent of Flask, SQLAlchemy and the
frontend. `mapreduce/service.py` owns readiness checks, safe argv construction,
execution, output verification, lifecycle persistence and retries. Routes must
not call `subprocess` or create Hadoop clients directly.

Migration `006 genuine_hadoop_streaming_mapreduce` extends the existing
`hadoop_jobs` table without deleting its legacy records. Never edit migrations
001–006 after application. Legacy rows are deliberately `legacy_unverified`.

Phase 7 configuration is:

- `HADOOP_MAPREDUCE_ENABLED`
- `HADOOP_EXECUTABLE`
- `HADOOP_STREAMING_JAR`
- `HADOOP_STREAMING_PYTHON`
- `HADOOP_MAPREDUCE_BASE_PATH`
- `MAPREDUCE_LOCAL_SIMULATION_ENABLED`
- `MAPREDUCE_TIMEOUT_SECONDS`
- `MAPREDUCE_OUTPUT_PREVIEW_ROWS`
- `MAPREDUCE_MAX_LOG_CHARS`
- `RUN_HADOOP_STREAMING_INTEGRATION_TESTS`

Run focused checks with:

```powershell
python -m py_compile mapreduce\engagement_mapper.py mapreduce\engagement_reducer.py mapreduce\service.py
python -m unittest test_mapreduce.py -v
```

The optional real-Hadoop integration test is described in `MAPREDUCE.md`. It
must remain opt-in, use an isolated HDFS directory, and must not be interpreted
as passed when skipped. The frontend uses the central API client through
`mapReduceService.js`.

## Phase 8 reproducible training development

`ml_training/service.py` is the single training implementation. Routes must not
fit estimators, invent metrics or write files directly. It reads canonical
validated `ingestion_staged_rows`, builds a leakage-safe scikit-learn pipeline,
and evaluates an untouched stratified hold-out. Baseline mode fits deterministic
Random Forest; comparison mode runs stratified GridSearchCV over logistic,
decision-tree and random-forest candidates and selects cross-validated macro F1.
The background worker persists lifecycle steps, heartbeat and safe failure
evidence before storing checksum-verified artifacts through the storage adapter.
`n_jobs=1` and the fixed random state make repeated runs reproducible.

Migration 007 adds provenance, metric and artifact columns/indexes. Existing
rows become `legacy_unverified`; never edit migrations 001-007 after applying.
Configuration is `ML_TRAINING_RANDOM_STATE`, `ML_TRAINING_TEST_SIZE`,
`ML_TRAINING_MIN_ROWS`, `ML_TRAINING_RECOMMENDED_ROWS`,
`ML_TRAINING_CV_FOLDS`, `ML_TRAINING_N_ESTIMATORS`, and
`ML_MODEL_BASE_PATH`. POST returns 202; clients poll the persisted job until
`completed` or `failed`. Migration 016 is additive and stores observability
fields without resetting older jobs.

```powershell
python -m py_compile ml_training\service.py train_model.py routes.py
python -m unittest test_ml_training.py -v
```

Joblib loads only from controlled paths after SHA-256 verification. Registry
Phase 9 does not use `ml_engine.py`; it loads the active registered pipeline.

## Phase 9 prediction development

`prediction/service.py` is the only implementation for single/batch inference,
history, CSV export, role scope, alert suppression, and lifecycle updates.
Routes must not load models or calculate risk independently. Migration 008 is
additive and must not be edited after application.

Configuration is `PREDICTION_MEDIUM_RISK_THRESHOLD`,
`PREDICTION_HIGH_RISK_THRESHOLD`, `PREDICTION_ALERT_THRESHOLD`,
`PREDICTION_ALERT_SUPPRESSION_HOURS`, `PREDICTION_HISTORY_LIMIT`, and
`PREDICTION_BATCH_MAX_ROWS`.

```powershell
python -m py_compile prediction\service.py routes.py
python -m unittest test_prediction.py -v
```

## Phase 10 dashboard development

`dashboard/service.py` is the read projection and role-isolation boundary.
Active role pages share `RoleDashboard.jsx` and `dashboardService.js`. Do not
calculate new telemetry in React or restore seeded notifications.

The realtime strategy is intentionally controlled polling. `realtimeService.js`
owns one timer, prevents concurrent requests, de-duplicates stable backend
event IDs through `notificationStore.js`, and stops on authorization failure.
No Socket.IO dependency or server is required.

```powershell
python -m compileall -q dashboard routes.py test_dashboards.py
python -m unittest test_dashboards.py -v
```

## Account directory references and account CSV imports

`database.get_account_form_options()` is the single read model for account
form references. It combines the department master with recorded legacy
profile values, removes case-insensitive duplicates, exposes active course
names, exposes migration-010 semester/status catalogues, and derives class keys only from real student enrollment or teacher
assignment rows. Create/update routes and `account_import_service.py` validate
submitted values against that projection.

Migration 010 is additive and creates `student_semester_levels` plus
`student_profile_statuses`. Student status is an academic-lifecycle field,
while `users.is_active` remains the independent sign-in control. The update
route writes an `Update Student Lifecycle` audit event whenever the lifecycle
value changes. Blank optional LMS/study metrics are persisted as null rather
than silently converted into zero.

Teacher and Analyst CSVs use a dedicated two-step validate/confirm service
because they contain credentials and role profiles, not educational ML
features. Confirmation reparses the CSV, verifies its SHA-256 checksum, hashes
passwords, writes accounts/profiles/class assignments and the audit event in
one transaction, and rolls the entire transaction back on failure.

```powershell
python -m py_compile account_import_service.py database.py routes.py config.py
python -m unittest test_auth_security.TestAuthenticationSecurity.test_account_form_options_are_dynamic_unique_and_persist_teacher_classes -v
```

## Requirements-hardening services

- auth_rate_limit.py owns persistent keyed-hash login failure windows and
  temporary lockouts. Successful authentication clears both limiter subjects.
- realtime_ingestion.py owns strict event validation, idempotency, role scope,
  append-only evidence and synchronous database projection.
- ingestion_service.py owns CSV and XLSX parsing before the shared validation
  and staging path. XLSX support is limited to the active worksheet.
- analyst statistical endpoints use recorded database rows and SciPy. Missing
  data returns a documented 4xx/501 state instead of a fallback number.

Additive migrations 013, 014 and 015 create persistent login-limit records, the
educational event ledger, and anomaly evidence status. Apply them with:

    python manage.py db upgrade

Never use seed-demo during a production or preservation migration.

Configuration:

    LOGIN_RATE_LIMIT_MAX_FAILURES=5
    LOGIN_RATE_LIMIT_WINDOW_SECONDS=900
    LOGIN_LOCKOUT_SECONDS=900
    MAX_REALTIME_EVENTS_PER_REQUEST=100

Focused verification:

    python -m unittest test_auth_security test_ingestion test_realtime_ingestion test_analyst_api test_teacher_api -v
    python -m compileall -q -x "\\.venv" .

Kafka and Spark legacy routes intentionally return HTTP 501. Do not add static
topics, lag, executors, jobs, capacity or progress. A distributed-stream
requirement needs an actual broker/processor deployment and integration proof.
