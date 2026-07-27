# EduPredict

Detailed audit evidence, role scope, filtering, pagination and exports are documented in [`docs/AUDIT_LOGS.md`](docs/AUDIT_LOGS.md).


EduPredict is a classroom-ready Flask, React, SQLite, Hadoop, and machine-learning project for student-retention analytics.

EduPredict follows a strict no-fabrication policy. Automatic demo seeding and Local Demo Storage are disabled by default. Dashboard counts, validation results, previews, notifications and job states must come from persisted backend evidence. Synthetic fixtures are restricted to isolated automated tests and are never loaded into the development or production database automatically.

## Aptech demonstration navigation

The authenticated UI uses a shared role-aware sidebar and header. Every active item maps to a registered, meaningful demonstration route; duplicate and mock-heavy legacy pages are preserved in source but hidden from active navigation. Authenticated users can open the public website and return to their backend-verified role dashboard without signing in again.

- [Navigation audit and route matrix](docs/UI_NAVIGATION_AUDIT.md)
- [Evaluator demonstration guide](docs/DEMO_GUIDE.md)
- [Basic requirements and hardcoding audit](docs/BASIC_REQUIREMENT_AUDIT.md)

Focused frontend checks:

```powershell
cd edupredict-frontend
npm run verify:navigation
npm run build
```

## Local setup

### Backend

```powershell
cd edupredict-backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py db upgrade
python manage.py seed-demo
python main.py
```

The backend listens on `http://127.0.0.1:5000` by default.

### Frontend

```powershell
cd edupredict-frontend
npm install
npm run dev
```

The frontend uses `http://localhost:5000/api` unless `VITE_API_URL` is set.

## Development-only demo accounts

These accounts are synthetic local data, not production credentials. Override the corresponding environment variables before running `python manage.py seed-demo` on any shared environment.

| Role | Email | Local default password | Environment variables |
| --- | --- | --- | --- |
| Administrator | `admin@edupredict.com` | `Admin@123` | `DEMO_ADMIN_EMAIL`, `DEMO_ADMIN_PASSWORD` |
| Teacher | `teacher@edupredict.com` | `Teacher@123` | `DEMO_TEACHER_EMAIL`, `DEMO_TEACHER_PASSWORD` |
| Student | `student@edupredict.com` | `Student@123` | `DEMO_STUDENT_EMAIL`, `DEMO_STUDENT_PASSWORD` |
| Analyst | `analyst@edupredict.com` | `Analyst@123` | `DEMO_ANALYST_EMAIL`, `DEMO_ANALYST_PASSWORD` |

The seed is deterministic and non-destructive: existing users and useful records are preserved. New user accounts and password changes require at least 12 characters with uppercase, lowercase, numeric, and special characters. The shorter legacy defaults above are accepted only for pre-seeded development accounts and should be changed for shared use.

## Authentication and authorization

- Passwords are stored as Werkzeug password hashes, never plaintext.
- JWTs have issuer, audience, issued-at, not-before, expiry, ID, and server-side token-version claims.
- `/api/auth/me` validates and refreshes the browser's cached user identity.
- `POST /api/auth/logout` revokes all currently issued tokens for the account.
- Password changes also revoke old tokens.
- Protected APIs reload the current account and role from the database; browser role values are only a navigation aid.
- Missing/invalid sessions return HTTP 401; authenticated users without a required role receive HTTP 403.

## Database workflow

SQLite remains the supported full-application database because many existing feature routes contain SQLite-specific SQL. `DATABASE_URL` currently supports SQLite URLs, for example:

```powershell
$env:DATABASE_URL = "sqlite:///C:/data/edupredict.db"
```

PostgreSQL is not advertised as a full runtime option yet: switching it on while legacy route queries remain would be unsafe. The new core data layer is SQLAlchemy-based so those routes can be ported incrementally in a later phase.

Useful commands:

```powershell
python manage.py db status
python manage.py db upgrade
python manage.py db backup .\backups\edupredict-before-change.db
python manage.py seed-demo
```

Migrations are versioned in `schema_migrations`, checksum-verified, additive, and transaction-wrapped. They add authentication lifecycle fields and the core entities `academic_records`, `lms_activity_records`, `datasets`, `ingestion_jobs`, `training_jobs`, `predictions`, `risk_alerts`, `notifications`, and `support_requests`. Existing `users`, `students`, attendance, model registry, and audit tables are preserved.

## Production configuration

Set at minimum:

```powershell
$env:APP_ENV = "production"
$env:SECRET_KEY = "a-long-random-secret-from-a-secret-manager"
$env:AUTO_SEED_DEMO_DATA = "false"
$env:CORS_ORIGINS = "https://your-frontend.example"
```

The backend refuses to start in production without `SECRET_KEY`. See [`edupredict-backend/.env.example`](edupredict-backend/.env.example) for the complete configuration contract.

## Tests

From `edupredict-backend`:

```powershell
python -m unittest discover -p "test_*.py"
```

From `edupredict-frontend`:

```powershell
npm run build
```

## Phase 5: real educational CSV ingestion

Administrators and analysts have a genuine two-step ingestion workflow at
`/admin/datasets` and `/analyst/datasets`:

1. upload and validate a UTF-8 CSV;
2. inspect backend-generated counts, normalized columns, aliases, preview rows,
   existing-student conflicts and rejection reasons;
3. explicitly confirm one transactional database ingestion;
4. download formula-safe rejected rows and inspect persistent dataset/job history.

Validation never creates or updates a student. Confirmation persists only the
staged valid rows and rolls the entire transaction back on failure. Duplicate
IDs within a file keep the first valid occurrence. Existing IDs receive limited
profile updates plus new immutable ingestion-domain records; unrelated identity,
GPA, status and historical attendance are not overwritten.

The synthetic demonstration file is
[`samples/synthetic_educational_ingestion.csv`](samples/synthetic_educational_ingestion.csv).
It contains more than 100 valid fictional rows plus intentional invalid values,
duplicates and missing fields. See [`docs/DATA_INGESTION.md`](docs/DATA_INGESTION.md)
for the complete contract.

## Phase 6: genuine storage integration

EduPredict uses one storage abstraction with a real WebHDFS adapter. The
checked-in runtime profile enables genuine HDFS and disables Local Demo
Storage. It reports `HDFS Connected` only after a successful WebHDFS request;
otherwise it reports `HDFS Unavailable` honestly and keeps database-backed
features available.

Administrators and analysts use `/admin/storage` or `/analyst/storage` to
browse backend-returned logical paths, upload/download, inspect checksums and
create approved directories. Only administrators may move or delete. Phase 5
validation stores original, normalized, rejected and metadata artifacts when
possible; storage failure is recorded without corrupting database ingestion.

Current HDFS-only runtime configuration:

```powershell
$env:HDFS_ENABLED = "true"
$env:HDFS_LOCAL_DEMO_ENABLED = "false"
$env:HADOOP_MAPREDUCE_ENABLED = "true"
$env:MAPREDUCE_LOCAL_SIMULATION_ENABLED = "false"
```

Real HDFS requires a separately installed/running NameNode, DataNode and
WebHDFS service. EduPredict does not install, format or start Hadoop. See
[`docs/STORAGE_ARCHITECTURE.md`](docs/STORAGE_ARCHITECTURE.md) and
[`docs/HADOOP_SETUP.md`](docs/HADOOP_SETUP.md).

## Phase 7: Python Hadoop Streaming MapReduce

Administrators and analysts can run the deterministic student engagement/risk
aggregation at `/admin/mapreduce` or `/analyst/mapreduce`. The standalone
Python mapper validates Phase 5 canonical CSV records and the reducer calculates
per-student attendance, assignment, LMS, session, engagement, failed-subject,
score and record-count aggregates.

With a genuine Hadoop executable, Streaming JAR, and connected HDFS, the service
constructs and runs a real Hadoop Streaming argv command. Without those
prerequisites, the default classroom mode is clearly labelled **Local MapReduce
Simulation**. It executes the same mapper and reducer locally but is not Hadoop
or distributed processing. Jobs, paths, bounded diagnostics, output previews,
checksums and retry lineage are persisted; old simulated records are labelled
`legacy_unverified`.

See [`docs/MAPREDUCE.md`](docs/MAPREDUCE.md) for the exact record contract,
security model, configuration and opt-in real-Hadoop verification.

## Phase 8: reproducible machine-learning training

Administrators and analysts use `/admin/training` or `/analyst/ml-center` to
train a genuine scikit-learn baseline or compare tuned
`LogisticRegression`, `DecisionTreeClassifier` and
`RandomForestClassifier` candidates from completed Phase 5 validated rows.
The pipeline applies training-fold median/mode imputation, standard scaling,
one-hot encoding, a fixed stratified train/test split, balanced class weights
and a fixed random state. It records real held-out per-class and aggregate
metrics, confusion matrix, classification report, cross-validation evidence
and aggregated source-column feature importance. Jobs are queued, polled and
tracked through persisted lifecycle stages; no estimator progress is invented.

The fitted pipeline, fitted preprocessor and safe metadata are written through
the selected Phase 6 storage adapter with SHA-256 verification. Migration 007
additively links versions and jobs to datasets, parameters, library versions,
timestamps and artifacts. Legacy registry numbers remain preserved but are
labelled `legacy_unverified` and never shown as verified metrics.

Registry activation verifies and selects the artifact consumed by the Phase 9
prediction service. See [`docs/ML_TRAINING.md`](docs/ML_TRAINING.md).

## Phase 9: genuine predictions and academic-risk alerts

The active Phase 8 pipeline powers strict-schema single and validated-dataset
batch predictions. Results persist both probabilities, normalized risk score,
tier, model version, timestamp, non-causal explanation and decision-support
disclaimer. Role-scoped history, high-risk distribution, formula-safe CSV and
deduplicated unread/read/resolved alerts are backed by additive migration 008.

Administrators use `/admin/predictions`, analysts `/analyst/predictions`,
teachers `/teacher/insights`, and students `/student/insights`. Teacher scope
comes from class assignments; student scope is the linked personal record. See
[`docs/PREDICTIONS_AND_ALERTS.md`](docs/PREDICTIONS_AND_ALERTS.md).

## Phase 10: real role dashboards and controlled updates

The active administrator, teacher, student and analyst dashboards now load
role-scoped records from `/api/dashboards/*`. Invented dashboard KPIs, schedules,
anomaly lists, study charts and notification-store seed messages were removed.
Storage and MapReduce modes retain their honest Phase 6/7 labels, and verified
model metrics retain their Phase 8 provenance.

The application uses one authenticated controlled-polling feed at
`/api/dashboard/events`. It delivers only persisted final-state ingestion,
storage, MapReduce, training, alert and personal notification events. The
unused Socket.IO client was removed because no Socket.IO server exists. See
[`docs/DASHBOARDS_AND_EVENTS.md`](docs/DASHBOARDS_AND_EVENTS.md).

## Secure role account management

The administrator **People > Users** workspace manages teacher, student, and
analyst accounts in one non-duplicated interface. Additive migration 009 stores
contact/start or enrollment details, notification preferences, notes,
creator/updater evidence, login counts, student batch/support metadata, and
analyst assignment scope without replacing existing rows. Backend-derived
permissions and recorded student ML risk remain read-only. Profile uploads are
content-validated, and account removal is a reasoned, audited soft
deactivation rather than deletion. See [`docs/USER_GUIDE.md`](docs/USER_GUIDE.md#manage-individual-teacher-student-and-analyst-accounts).

Department choices are loaded from recorded database departments and existing
profiles, deduplicated case-insensitively, and validated again by the backend.
Teacher class assignments use recorded course, semester, and section keys—no
free-text class spelling is accepted. Administrators may also validate,
preview, and explicitly confirm dedicated Teacher or Analyst account CSVs from
the same Users workspace. This account import remains separate from Phase 5
student educational-data ingestion.

Student creation does not prefill invented age, attendance, GPA, LMS, or study
metrics. Required academic values must be entered explicitly and optional
unrecorded metrics remain null. Additive migration 010 provides configurable
semester-level and student-lifecycle reference catalogues. The Student form
loads Department, Semester, and Status options from the backend; submitted
values are validated against those active catalogues.

## Requirements audit and honest capability labels

The active implementation is mapped against the original Aptech requirements
in [docs/REQUIREMENTS_GAP_AUDIT.md](docs/REQUIREMENTS_GAP_AUDIT.md). EduPredict
does not present unavailable external services as working infrastructure:

- Kafka and Spark legacy telemetry endpoints return explicit HTTP 501 responses;
- HDFS and Hadoop Streaming report their genuine runtime state;
- local MapReduce simulation is disabled by default and remains labelled local
  simulation if explicitly enabled for isolated development tests;
- near-real-time educational events are authenticated, idempotent, synchronous
  database events, not a fabricated distributed message stream.

Login failures are protected by persistent keyed-hash rate-limit records. CSV
and XLSX active-worksheet uploads share the same two-step validation and
transactional confirmation flow. Verified anomaly scans use recorded values.

The project is not labelled 100% compliant until the external HDFS/Hadoop
execution proofs and the remaining integrations in the gap audit are present.
