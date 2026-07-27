# EduPredict API

## Dataset validation and provenance

- `POST /api/datasets/validate` validates one CSV and accepts multipart `file`, `source_type` and optional `change_log`.
- `POST /api/datasets/validate-batch` validates multiple CSV files independently. A mixed result uses HTTP `207`.
- `GET /api/datasets` supports `search`, `status`, `source_type` and `limit` and returns uploader/source/version provenance.
- `GET /api/ingestion-jobs` supports `search`, `status`, `source_type` and `limit`.

Accepted source types are `csv_upload`, `lms_csv_export` and `api_csv`. These describe provenance; the transported file format remains CSV.

All Phase 5 routes are prefixed with `/api`, require a valid bearer token, and
accept only the database roles `super_admin`, `analyst`, or `analyst_agent`.
Teacher and student roles receive HTTP 403. The server never trusts a role sent
by the browser.

## Educational ingestion routes

| Method | Route | Success | Purpose |
| --- | --- | --- | --- |
| POST | `/datasets/validate` | 201 | Multipart `file` upload; creates dataset/job staging and validates without changing students |
| GET | `/datasets` | 200 | Authorized dataset history |
| GET | `/datasets/<dataset_id>` | 200 | Dataset metadata and validation summary |
| GET | `/ingestion-jobs` | 200 | Authorized ingestion-job history |
| GET | `/ingestion-jobs/<job_id>` | 200 | Job validation/result details |
| POST | `/ingestion-jobs/<job_id>/confirm` | 200 | Explicit one-transaction persistence of staged valid rows |
| GET | `/ingestion-jobs/<job_id>/rejected-rows` | 200 | Structured rejection rows, codes and reasons |
| GET | `/ingestion-jobs/<job_id>/rejected-rows.csv` | 200 | Formula-safe CSV attachment |

The former `POST /users/bulk-upload` endpoint returns HTTP 410. It no longer
writes `student_dataset.csv` or contacts HDFS.

Successful responses use:

```json
{"success": true, "data": {}, "message": "Dataset validated successfully."}
```

Errors use:

```json
{
  "success": false,
  "error": {
    "code": "MISSING_REQUIRED_COLUMNS",
    "message": "The uploaded dataset is missing required columns.",
    "details": {"missing_required_columns": ["student_id"]}
  }
}
```

Relevant statuses are 400 malformed upload, 401 missing/invalid authentication,
403 forbidden role/ownership, 409 duplicate file or invalid job state, 413 file
too large, 422 readable but invalid dataset content, and 500 unexpected
transaction failure. Internal paths and stack traces are not returned.

## Storage routes (Phase 6)

All routes are prefixed with `/api` and require a bearer token. Administrator
and analyst access is backend-enforced; only administrators can move or delete.

| Method | Route | Success | Purpose |
| --- | --- | --- | --- |
| GET | `/storage/status?refresh=true` | 200 | Honest selected-backend health, including disabled/unavailable states |
| GET | `/storage/browse?path=/edupredict` | 200 | Real logical directory listing |
| GET | `/storage/file-status?path=...` | 200 | File type, size, time and calculated SHA-256 |
| GET | `/storage/download?path=...` | 200 | Stored file attachment |
| POST | `/storage/directories` | 201 | JSON `{ "path": "reports/example" }` |
| POST | `/storage/upload` | 201 | Multipart `file` and logical directory `path` |
| POST | `/storage/move` | 200 | Administrator JSON `source` and `destination` |
| DELETE | `/storage/path?path=...&recursive=true` | 200 | Explicit administrator deletion; root prohibited |
| POST | `/datasets/<dataset_id>/retry-storage` | 200 | Retry staged artifacts; accepts an optional checksum-matching original CSV |

Invalid paths return 400, unauthenticated requests 401, forbidden roles 403,
missing paths 404, conflicts 409, oversized uploads 413 and unavailable selected
storage 503. Status output never contains credentials or physical local paths.
The retired simulated `/v1/analyst/hdfs/*` routes return 410.

## MapReduce routes (Phase 7)

All routes are prefixed with `/api` and require a bearer token backed by an
administrator or analyst database role. Teachers and students receive 403.

| Method | Route | Success | Purpose |
| --- | --- | --- | --- |
| GET | `/mapreduce/status` | 200 | Honest Hadoop readiness, effective mode, cancellation support and eligible datasets |
| GET | `/mapreduce/jobs` | 200 | Persistent job history, including legacy-unverified records |
| POST | `/mapreduce/jobs` | 201 | Create and synchronously execute `{ "dataset_id": 2, "mode": "auto" }` |
| GET | `/mapreduce/jobs/<job_id>` | 200 | Job lifecycle, logical paths, safe diagnostics, counts and preview |
| GET | `/mapreduce/jobs/<job_id>/output` | 200 | Read and verify completed `part-*` output through selected storage |
| POST | `/mapreduce/jobs/<job_id>/retry` | 201 | Create a new attempt linked to a final-state job |

Modes are `auto`, `hadoop`, and `local_simulation`. Explicit Hadoop requests
return 503 when genuine prerequisites are unavailable; they never fall back
silently. A resource may be created with status `failed` when real execution
started but failed—HTTP 201 records the job evidence, not processing success.
Only `status=completed` with `verified_execution=true` is successful work.

Invalid input is 400, missing jobs/datasets 404, active-job retry or invalid
state 409, and unavailable requested execution 503. The retired random
`/hadoop/jobs` and `/hadoop/jobs/submit` routes return 410.

## Reproducible ML training routes (Phase 8)

All routes are prefixed with `/api` and require an administrator or analyst
bearer token. Dataset ownership is enforced for non-administrators.

| Method | Route | Success | Purpose |
| --- | --- | --- | --- |
| GET | `/ml-training/status` | 200 | Settings, storage state and eligible completed datasets |
| GET | `/ml-training/jobs` | 200 | Authorized persistent job history |
| POST | `/ml-training/jobs` | 202 | Queue `{ "dataset_id": 1, "target": "dropout_status", "strategy": "baseline" }` or `model_comparison` |
| GET | `/ml-training/jobs/<job_key>` | 200 | Persisted stage/step progress, metrics, timestamps, safe failure and artifact evidence |
| GET | `/ml-training/models` | 200 | Role-scoped verified and explicitly legacy-unverified versions |
| GET | `/ml-training/models/<version>` | 200 | Per-class/aggregate metrics, matrix, preprocessing, comparison, provenance and checksums |
| GET | `/ml-training/models/<version>/artifact` | 200 | Re-verify SHA-256 and download the joblib pipeline |
| POST | `/ml-training/models/<version>/activate` | 200 | Checksum/load and at-risk quality-gate verification before activation |

The `/models/*` compatibility routes use the same service and no longer
generate metrics. Validation errors use 422, state/artifact conflicts use 409,
and unavailable artifact storage uses 503. Failures persist a safe reason and
do not register a completed model.

## Prediction and risk-alert routes (Phase 9)

All routes are prefixed with `/api`, require a bearer token, and enforce role
and student scope in the backend.

| Method | Route | Success | Purpose |
| --- | --- | --- | --- |
| POST | `/predict/single` | 201 | Strict-schema inference using the active verified pipeline |
| POST | `/predictions/batch` | 201 | Persist predictions for a completed validated dataset |
| GET | `/predictions/students` | 200 | Authorized prediction-ready students and validated features |
| GET | `/predictions/datasets` | 200 | Administrator/analyst batch dataset eligibility |
| GET | `/predictions/history` | 200 | Role-scoped persistent history |
| GET | `/predictions/summary` | 200 | Real distribution, high-risk list and thresholds |
| GET | `/predictions/export.csv` | 200 | Role-scoped, formula-safe UTF-8 CSV |
| GET | `/risk-alerts` | 200 | Role-scoped alert centre |
| POST | `/risk-alerts/<id>/read` | 200 | Record read timestamp |
| POST | `/risk-alerts/<id>/resolve` | 200 | Resolve with required human note |

Missing active artifacts and incompatible state return 409. Invalid feature
schemas/ranges return 422. Unauthorized roles or students return 403. Every
result contains both probabilities, normalized score, risk level, model
version, timestamp, explanation evidence, and a non-causal disclaimer.

## Role dashboard and event routes (Phase 10)

All routes are prefixed with `/api` and require a bearer token. Dashboard role
scope is enforced from the database role, not from the URL or frontend state.

| Method | Route | Success | Purpose |
| --- | --- | --- | --- |
| GET | `/dashboards/admin` | 200 | Users, students, pipelines, model, predictions, alerts, audit and health |
| GET | `/dashboards/teacher` | 200 | Assignment-scoped students, attendance, engagement, risk, alerts and interventions |
| GET | `/dashboards/student` | 200 | Linked personal academic, attendance, engagement, prediction and notification records |
| GET | `/dashboards/analyst` | 200 | Dataset quality, storage, jobs, model evidence, predictions and exports |
| GET | `/dashboard/events?after=<ISO-8601>` | 200 | Role-filtered persisted event updates and next cursor |
| GET | `/admin/audit-logs` | 200 | Administrator-only, paginated database audit records with actor, category, action, description and timestamp |

The event response reports `strategy=controlled_polling`, a deterministic event
ID, `next_cursor`, `next_poll_seconds` and cursor-overlap seconds. Invalid
cursors/limits return 400 and cross-role dashboard access returns 403.

`/admin/audit-logs` accepts `search`, `category`, `days`, `page` and
`per_page` (maximum 100). Supported categories are `identity`, `academic`,
`data_pipeline`, `support`, and `system`. Non-administrator roles receive 403.
The `record_status=recorded` field means the audit event was persisted; it does
not fabricate an outcome that the originating operation did not store.

## Administrator account-directory routes

All routes below are prefixed with `/api`. The backend derives the caller role
from the authenticated token; a role or permission supplied by the browser is
never trusted.

| Method | Route | Success | Purpose |
| --- | --- | --- | --- |
| GET/POST | `/users/teachers` | 200/201 | List or create teacher accounts and profile metadata |
| GET/POST | `/users/students` | 200/201 | List or create student accounts and educational metadata |
| GET/POST | `/users/analysts` | 200/201 | List or create analyst accounts and assignment metadata |
| GET | `/users/form-options` | 200 | Departments, semester levels, student statuses, active subjects and recorded class sections |
| POST | `/users/imports/validate` | 200 | Validate and preview a Teacher/Analyst account CSV without persistence |
| POST | `/users/imports/confirm` | 201 | Revalidate checksum and transactionally create valid accounts |
| PUT | `/users/<user_id>` | 200 | Update the role-specific profile and audit metadata |
| PATCH | `/users/<user_id>/status` | 200 | Soft deactivate/reactivate; deactivation requires a reason |
| POST | `/users/<user_id>/photo` | 200 | Store a content-validated PNG/JPEG/WebP profile photo |

Directory records include a stable `audit_tracking_id`, actor metadata,
backend-derived `role_permissions`, notification preferences, login evidence,
and role-specific fields. Student prediction risk, model version, and formal
enrollments are read-only evidence. Profile-photo uploads reject empty files,
oversized content, unsupported signatures, and MIME/signature mismatches.

The form-options and account-import endpoints are administrator-only. Import
confirmation accepts multipart `account_type`, `file`, and the SHA-256
`checksum` returned by validation. A changed file or a second import of the
same accounts returns 409 rather than duplicating users.
Student create/update requests must send a Department, Semester and lifecycle
Status returned by `/users/form-options`. Unsupported spellings return 400.
Lifecycle updates do not implicitly deactivate the linked login; account access
remains controlled by `/users/<user_id>/status` and its required reason.

## Authentication hardening

POST /api/auth/login applies persistent failure windows and temporary account
lockouts. A blocked request returns HTTP 429 with error code
LOGIN_RATE_LIMITED and includes Retry-After. Limiter subjects are keyed hashes;
raw email and source addresses are not stored in the limiter table.

## Educational event ingestion

| Method | Route | Roles | Purpose |
| --- | --- | --- | --- |
| POST | /api/stream/events | Administrator, analyst; teacher for assigned attendance | Validate, idempotently record and synchronously project educational events |
| GET | /api/stream/events | Administrator, analyst | Inspect the persisted event ledger |

Supported event types are academic.record, lms.activity, and attendance.mark.
Each event needs a stable event_key, ISO timestamp, student_id, and its
type-specific payload. The response reports distributed_streaming=false and
message_broker=null; this endpoint is not Kafka or Spark Streaming.

## Analytics evidence and unavailable infrastructure

| Method | Route | Result |
| --- | --- | --- |
| POST | /api/analytics/anomalies/scan | Runs valid-range and Tukey-IQR checks on recorded student values |
| POST | /api/v1/analyst/anomalies/scan | Analyst-compatible alias for the same verified scan |
| POST | /api/v1/analyst/stats/correlation | Paired Pearson correlation using SciPy |
| POST | /api/v1/analyst/stats/hypothesis-test | Welch two-sample t-test over recorded groups |
| POST | /api/v1/analyst/stats/time-series | Disclosed OLS course/enrollment demand trend |
| GET | /api/v1/analyst/pipeline/kafka-status | HTTP 501; no Kafka metrics are invented |
| GET | /api/v1/analyst/pipeline/spark-jobs | HTTP 501; no Spark jobs are invented |
| GET | /api/v1/analyst/institutional/program-outcomes | HTTP 501 when evidence is not recorded |

Legacy anomaly rows are labelled legacy_unverified. Normal analyst and teacher
feeds return verified evidence only.

## Detailed audit evidence

| Method | Route | Roles | Purpose |
| --- | --- | --- | --- |
| GET | `/api/audit-logs` | Administrator, analyst, teacher | Paginated role-scoped audit evidence |
| GET | `/api/audit-logs/export.csv` | Administrator, analyst, teacher | Export the current filters as safe UTF-8 CSV |
| GET | `/api/audit-logs/export-data` | Administrator, analyst, teacher | Return filtered rows for authenticated PDF generation |

Filters include keyword, actor, action, dataset/job, category, severity,
operation status, entity type, date range, page and page size. Administrator
responses include IP and user-agent. Analyst responses are limited to pipeline
events, teacher responses to the current teacher's own actions, and students
receive HTTP 403. Pipeline lifecycle records use real persisted dataset/job
identifiers and states; the API does not invent progress or events.

The detailed evidence model and UI are documented in
[`AUDIT_LOGS.md`](AUDIT_LOGS.md).
