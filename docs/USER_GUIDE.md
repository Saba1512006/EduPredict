# EduPredict User Guide

## Reviewing a dataset safely

Choose one or more CSV files, select the truthful source, and optionally record what changed from the previous version. Validation does not persist student academic records. Review the backend sample preview, automatic preprocessing log and row-level errors first. Use **View all rejected rows** or **Download error log CSV** for complete rejection evidence, then explicitly confirm only a validated job. Dataset/job history can be searched by filename and filtered by status, source and date. The header bell receives persisted validated/completed/failed job events; it is not simulated.

## Import educational CSV data

Sign in as an Administrator or Data Analyst and open **Dataset Ingestion**.
Teachers and students cannot use bulk ingestion.

1. Drop a `.csv` file into the upload area or use the file picker.
2. Select **Validate dataset**. This creates database staging only; it does not
   modify students.
3. Review Total, Valid, Invalid, Duplicates and Existing conflicts.
4. Inspect normalized columns, alias mappings, missing values, warnings, the
   backend preview and every rejection reason shown in the preview.
5. Download rejected rows when corrections are needed.
6. If the job is `validated`, choose **Confirm ingestion** and approve the
   confirmation dialog.
7. Review the real Inserted, Updated, Skipped and Rejected counts.
8. Dataset and job history persist after refresh and sign-in.

There is no simulated progress bar. “Validating” and “Ingesting” only indicate
an active request. A failed database transaction saves no partial student or
domain records. Reconfirming a completed job returns a conflict.

### Common errors

- **Unsupported file type:** only CSV is accepted.
- **Missing required columns:** add `student_id`, `full_name`, `course`, and
  `semester`; a new student also needs a valid `email`.
- **Duplicate headers:** two headers normalize to the same canonical column.
- **Duplicate dataset:** the same SHA-256 file already has an active/completed job.
- **Backend unavailable:** keep the selected file, restore Flask, and retry.

## Browse stored dataset artifacts

Administrators use **Storage Browser** at `/admin/storage`; analysts use
`/analyst/storage`. The older `/admin/hadoop` and `/analyst/hdfs` URLs remain
aliases but show the same honest browser.

1. Read the backend badge and health state first.
2. If **Local Demo Storage** appears, read its warning: it is not Hadoop or
   distributed storage.
3. Use breadcrumbs to browse logical `/edupredict/...` paths.
4. Select a file to display its integrity and SHA-256, then download it.
5. Create directories or upload only in role-approved areas. Analysts cannot
   move or delete arbitrary paths.
6. Administrators receive explicit confirmation before recursive deletion.
7. Use **Retry health check** after restoring WebHDFS.

Dataset history shows storage backend, status, logical paths, checksum,
integrity, last attempt, safe error and retry action. Older datasets may require
their original CSV; the backend accepts it only when SHA-256 matches.

**Disabled** means no external adapter is selected. **Unavailable** means HDFS
was selected but did not answer. Neither state displays fake folders, and
completed database ingestion remains available.

## Run the engagement MapReduce job

Administrators open `/admin/mapreduce`; analysts open `/analyst/mapreduce`.

1. Read the execution badge. **Local MapReduce Simulation** is a local
   classroom run, not Hadoop or distributed processing.
2. Select a completed dataset that has a validated storage artifact.
3. Choose **Automatic honest selection**, explicit local simulation, or
   **Genuine Hadoop Streaming only**.
4. Select **Run aggregation**. The loading state represents the real request;
   there is no invented percentage.
5. Inspect status, timestamps, input/output logical paths, input/output and
   malformed counts, safe diagnostics, and per-student output preview.
6. A failed or completed final-state job can be retried. Retry creates a new
   job and preserves the original evidence.
7. Reload the page to confirm history remains in the database.

If Hadoop is selected explicitly but the executable, Streaming JAR, WebHDFS or
HDFS permissions are unavailable, the request fails honestly. Local Simulation
does not prove Hadoop availability. Model retraining is not part of Phase 7.

## Train and inspect a reproducible model

Administrators open `/admin/ml-models`; analysts open `/analyst/ml-center`.

1. Select an authorized completed ingestion dataset with at least 30 validated
   rows and both target classes.
2. Select `dropout_status` or `retention_status`, review feature/checksum evidence, and note whether row coverage is limited.
3. Choose the deterministic Random Forest baseline or the real three-classifier comparison/tuning strategy.
4. Start training. The page polls queued/running/completed/failed database states and shows completed lifecycle steps, not fabricated estimator progress.
5. Inspect safe failure codes or real held-out per-class, macro/micro/weighted metrics, confusion matrix and feature importance.
6. Inspect preprocessing, selected hyperparameters, CV comparison, library versions and artifact checksums.
7. Download the checksum-verified joblib pipeline where authorized.
8. Activate only a version that passes the at-risk quality gate. Phase 9 predictions use
   this active version after checksum verification.
7. Reload to verify history remains.

Legacy versions have no displayed metrics and cannot be activated. Common
failures are missing targets, one class, too few rows, another job, or storage.

## Run predictions and manage academic-risk alerts

Administrators use `/admin/predictions` or `/admin/alerts`; analysts use
`/analyst/predictions`; teachers use `/teacher/insights`; students use
`/student/insights`.

1. Confirm a verified model is active.
2. Select an authorized student. The form loads the latest validated feature
   values; review them before submitting the real request.
3. Administrators and analysts may select an eligible completed dataset and
   run batch inference. There is no simulated progress.
4. Review both probabilities, normalized score, risk tier, model version,
   explanation limits, and decision-support notice.
5. Use history, distribution, high-risk list, and CSV export. Reloading keeps
   the persisted database records.
6. Mark alerts read. Authorized staff may resolve an alert only with a note.

Teachers see students in assigned classes. Students see only their linked
record and cannot resolve alerts. Predictions are not disciplinary decisions
or causal explanations.

## Manage individual teacher, student, and analyst accounts

Administrators open **People > Users** and select the Teachers, Students, or
Analysts tab. Every record is a real database account; the separate Students
sidebar shortcut was retired to avoid a duplicate management screen.

1. Use **Add Teacher**, **Add Student**, or **Add Analyst**. Email and role ID
   uniqueness, required fields, email format, contact number, date values, and
   password policy are checked by the backend. The password meter is guidance;
   the server remains authoritative.
2. Teacher profiles support employee/department details, subjects, assigned
   classes, contact/start date, notes, and notification preferences. The
   permissions panel is read-only and comes from backend RBAC.
   Department is a database-loaded dropdown. Assigned classes are checkbox
   choices built from recorded course, semester, and section data; this avoids
   spelling variants that would break filters or teacher scope.
3. Student profiles support enrollment date/batch, guardian contact,
   performance notes and extracurriculars in addition to the academic feature
   fields. Formal enrolled courses, latest ML risk, model version, last login,
   and login count are recorded evidence and cannot be manually invented in
   the form.
   Department, Semester and Profile Status are backend-loaded dropdowns. New
   profiles do not receive invented age, attendance, GPA, LMS-login, or study
   values: required values must be entered and optional missing values remain
   **Not recorded**.
4. Analyst profiles support a constrained access-scope label, assigned
   tasks/reports, contact/start date, notes, and notifications. Access scope is
   descriptive assignment metadata; it never overrides backend role
   permissions.
5. Edit an existing account to upload a verified PNG, JPEG, or WebP photo up to
   the configured limit. Photos are stored under a generated server filename.
6. **Deactivate** requires a reason. It blocks login but preserves the account,
   academic history, predictions, and audit records. **Reactivate** restores
   access. There is no hard-delete action.

Each list and edit form displays a stable audit tracking ID plus recorded
creator/updater information when available. Existing legacy rows may honestly
show **Not recorded** for metadata introduced later.

Student lifecycle statuses have these real meanings:

- **Active:** currently enrolled and included in current-student operations.
- **On Leave:** temporarily away; profile, history and portal account remain.
- **Graduated:** programme completed; the profile remains historical evidence.
- **Withdrawn:** no longer enrolled; historical evidence remains preserved.

Lifecycle status does not silently change sign-in permission. Use the separate
**Deactivate/Reactivate** action, with its required reason, for account access.
Every lifecycle transition is stored in **Governance > Audit Logs** with the
previous and new value.

### Import teacher or analyst accounts from CSV

On the Teachers or Analysts tab, select **Import CSV**. This workflow creates
login accounts and linked role profiles; it is intentionally separate from
student educational **Data Ingestion**.

1. Use UTF-8 CSV. Required Teacher columns are `full_name`, `email`,
   `temporary_password`, `employee_id`, and `department`. Required Analyst
   columns replace `employee_id` with `analyst_id`.
2. Choose **Validate CSV**. Counts, safe preview rows, duplicate/existing
   conflicts, alias mappings, and rejection reasons come from the backend.
   Temporary passwords are never returned in the preview or audit response.
3. Review the result and select **Confirm import**. Only valid rows are inserted
   in one transaction; any database failure rolls back the whole confirmation.
4. Teacher `assigned_classes` is optional. When supplied, use exact recorded
   keys in the form `COURSE_CODE|SEMESTER_ID|SECTION`, separated by semicolons.
   Leaving it blank allows assignment later through the checkbox list.

Synthetic examples are available in `samples/synthetic_teacher_account_import.csv`
and `samples/synthetic_analyst_account_import.csv`. The configured limits are
`MAX_ACCOUNT_IMPORT_MB` and `MAX_ACCOUNT_IMPORT_ROWS`.

## Use the role dashboard

After login, the role home page loads recorded facts automatically. Use
**Refresh recorded facts** for an immediate update.

- Administrators review platform counts, service modes, active model evidence,
  latest-per-student risk, dataset history and audit activity. Dashboard cards
  and section links open their real management or history views.
- Teachers review assigned students, actual attendance outcomes, recorded
  engagement, current risk results, recipient alerts and intervention notes.
- Students see only their personal profile and records. “Not recorded” is used
  when a field or prediction does not exist. Model output is phrased as support
  information rather than a final decision.
- Analysts review data-quality counts, storage and MapReduce modes, held-out
  model metrics, feature importance, predictions, job histories and export
  locations.

While a dashboard is open, controlled polling checks for persisted platform
updates. It does not show typing indicators, fake activity, invented progress,
or a claimed WebSocket connection.

## Review administrator audit logs

Open **Governance > Audit Logs**. This read-only page loads the real database
audit trail and supports search, activity category, date range and pagination.
Account creation, profile edits, deactivate/reactivate actions, session events,
dataset actions and other workflows appear only when the backend recorded the
event. Use an actor email, an action such as `Deactivate User`, or affected
record text to locate a change. Deactivation preserves history; reactivation
restores sign-in access and both operations create separate audit records.

## Upload CSV or XLSX educational data

The Data Ingestion picker accepts CSV and XLSX. XLSX validation reads the active
worksheet only. If a workbook has additional worksheets, the validation result
warns you so hidden sheets are not mistaken for imported data. Preview, row
errors, duplicates, confirmation, history and rejected-row download all come
from the backend.

Do not rename another file type to .xlsx; content validation rejects it. Old
.xls files must first be exported to CSV or XLSX.

## Understand live-source labels

Authorized integrations may send academic, LMS and attendance events to
POST /api/stream/events. They are persisted idempotently, but the implementation
is synchronous database event processing, not Kafka or Spark Streaming.

The following states are honest:

- HDFS Connected means a real WebHDFS request succeeded;
- HDFS Unavailable means the configured service could not be reached;
- Hadoop Streaming Completed means a genuine Hadoop command completed and its
  output was read;
- Kafka/Spark Not Implemented means no distributed streaming service exists.

An anomaly scan checks recorded ranges and Tukey-IQR outliers. Its results are
decision-support evidence, not causal proof about a student.
