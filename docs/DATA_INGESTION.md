# Educational CSV Data Ingestion

## Provenance, versions and bulk validation

Every validated file records its source (`csv_upload`, `lms_csv_export` or `api_csv`), uploader, timestamp, SHA-256 checksum, stable version number, previous dataset ID and an optional operator change log. Files with the same normalized filename form an ordered version chain. Exact repeated checksums remain blocked.

`POST /api/datasets/validate-batch` accepts up to `MAX_DATASET_BATCH_FILES` CSV files and returns an honest result for each file. It does not claim native Excel support; XLS/XLSX files must first be exported to UTF-8 CSV. Administrator accounts can inspect all ingestion history. Analyst accounts can inspect only their own datasets and jobs. Teacher and student accounts receive `403`.

The backend validation response includes a real preview, complete rejected-row APIs, an error-log CSV and preprocessing counts. The preprocessing log records deterministic alias mapping, whitespace trimming, identifier/email/categorical normalization, numeric parsing and optional values preserved as null. Invalid mandatory data is never converted to zero.

All files and examples in this phase are synthetic. CSV is the only supported
format. Files must use UTF-8 or UTF-8 BOM and stay within the configured byte and
row limits.

## Columns

General required columns are `student_id`, `full_name`, `course`, and `semester`.
For a student ID not already in the database, `email` is conditionally required
because the preserved Phase 1–4 student schema requires a unique contact field.
Existing students may omit it; their identity email is never overwritten.

Prediction-ready columns are `student_id`, `previous_score`, `current_score`,
`failed_subjects`, `assignment_completion_rate`, `attendance_percentage`,
`lms_login_frequency`, `average_session_duration`, and `engagement_score`.
Missing prediction columns produce a warning, not a false readiness claim.

Optional columns are `email`, `age`, `gender`, all prediction feature columns,
`financial_support`, `dropout_status`, and `retention_status`.

Headers are trimmed, lower-cased, and have spaces/hyphens changed to underscores.
Punctuation is removed and repeated underscores collapse. Deterministic aliases:

| Alias | Canonical |
| --- | --- |
| `studentid` | `student_id` |
| `student_name`, `name` | `full_name` |
| `attendance`, `attendance_rate` | `attendance_percentage` |
| `assignment_rate`, `assignment_completion` | `assignment_completion_rate` |
| `lms_logins`, `login_frequency` | `lms_login_frequency` |
| `session_duration` | `average_session_duration` |
| `failed_courses` | `failed_subjects` |
| `risk_target` | `dropout_status` |

Two headers resolving to one canonical column fail validation; ambiguous columns
are never guessed. Unknown columns are reported and ignored for persistence.

## Validation rules

- `student_id`: required, upper-cased, internal whitespace becomes a hyphen;
  only letters, numbers, dot, underscore and hyphen; maximum 64 characters.
- `age`: whole number between configured minimum/maximum (10–100 by default).
- scores, attendance, assignment completion and engagement: finite 0–100.
- failed subjects and LMS logins: whole number, zero or greater.
- average session duration: finite number, zero or greater.
- gender: male, female, non-binary, other, or prefer-not-to-say aliases.
- financial support: yes/no boolean aliases.
- dropout status: `dropped_out` or `retained` (documented yes/no aliases accepted).
- retention status: `retained` or `not_retained`.
- contradictory target values reject the row.
- missing optional values become null; invalid mandatory values never become zero.

Each rejection stores the original physical row number, safe normalized row data,
machine-readable codes and human-readable reasons.

## Duplicate/update policy

The first valid student ID occurrence is staged; later occurrences in the same
CSV are rejected. A completed/active exact SHA-256 upload is blocked with HTTP
409. Existing student IDs are not duplicated: confirmation may update name,
gender, age, semester, current integer attendance and LMS login profile fields.
It never overwrites user identity, email, GPA, status, unrelated history or
session attendance. Every accepted row creates immutable Phase 5 academic,
attendance-percentage, LMS and outcome records linked to its dataset/job.

## Transaction and rejected exports

Validation creates dataset/job/staged/rejected database records only. Confirmation
uses one SQLAlchemy transaction. Any failure rolls back all student and domain
records, then marks the job failed in a separate safe transaction. A completed
job cannot be confirmed twice.

Rejected CSV cells beginning with `=`, `+`, `-`, or `@` after leading whitespace
receive an apostrophe prefix to prevent spreadsheet formula execution.

## Samples and limitations

- Demonstration: `samples/synthetic_educational_ingestion.csv` (101 valid rows
  plus intentional invalid/duplicate examples).
- Deterministic test fixture:
  `edupredict-backend/tests/fixtures/synthetic_ingestion_small.csv`.

CSV and XLSX are supported. For XLSX, only the active worksheet is ingested;
additional worksheets produce a visible warning. Workbooks are content parsed
with openpyxl, capped at 512 columns and the configured row limit. Cell dates
become ISO text and formula cells are retained as formula text for validation
rather than executed. Legacy binary XLS remains unsupported.

Validated artifacts use the selected Phase 6 storage adapter. A genuine HDFS
success is recorded only after WebHDFS succeeds; storage failure does not roll
back the already validated database evidence.

## Authenticated educational events

POST /api/stream/events accepts bounded JSON batches for academic.record,
lms.activity and attendance.mark. Each event has a stable idempotency key,
timestamp, student ID and strict type-specific payload. Accepted events are
appended to the ledger and projected synchronously into existing records. A
repeated key is not inserted twice. Teachers may submit attendance only within
their recorded assignment scope.

This API is near-real-time synchronous database processing. It is deliberately
not labelled Kafka, Spark Streaming or distributed ingestion. A vendor-specific
LMS connector is not included; exports or an authenticated integration client
must use the documented contracts.
