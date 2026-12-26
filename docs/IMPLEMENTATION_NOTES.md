# Implementation notes

How each part of EduPredict works, in the order it was built.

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
[`samples/synthetic_educational_ingestion.csv`](../samples/synthetic_educational_ingestion.csv).
It contains more than 100 valid fictional rows plus intentional invalid values,
duplicates and missing fields. See [`DATA_INGESTION.md`](DATA_INGESTION.md)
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
[`STORAGE_ARCHITECTURE.md`](STORAGE_ARCHITECTURE.md) and
[`HADOOP_SETUP.md`](HADOOP_SETUP.md).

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

See [`MAPREDUCE.md`](MAPREDUCE.md) for the exact record contract,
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
prediction service. See [`ML_TRAINING.md`](ML_TRAINING.md).

## Phase 9: genuine predictions and academic-risk alerts

The active Phase 8 pipeline powers strict-schema single and validated-dataset
batch predictions. Results persist both probabilities, normalized risk score,
tier, model version, timestamp, non-causal explanation and decision-support
disclaimer. Role-scoped history, high-risk distribution, formula-safe CSV and
deduplicated unread/read/resolved alerts are backed by additive migration 008.

Administrators use `/admin/predictions`, analysts `/analyst/predictions`,
teachers `/teacher/insights`, and students `/student/insights`. Teacher scope
comes from class assignments; student scope is the linked personal record. See
[`PREDICTIONS_AND_ALERTS.md`](PREDICTIONS_AND_ALERTS.md).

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
[`DASHBOARDS_AND_EVENTS.md`](DASHBOARDS_AND_EVENTS.md).

## Secure role account management

The administrator **People > Users** workspace manages teacher, student, and
analyst accounts in one non-duplicated interface. Additive migration 009 stores
contact/start or enrollment details, notification preferences, notes,
creator/updater evidence, login counts, student batch/support metadata, and
analyst assignment scope without replacing existing rows. Backend-derived
permissions and recorded student ML risk remain read-only. Profile uploads are
content-validated, and account removal is a reasoned, audited soft
deactivation rather than deletion. See [`USER_GUIDE.md`](USER_GUIDE.md#manage-individual-teacher-student-and-analyst-accounts).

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
in [REQUIREMENTS_GAP_AUDIT.md](REQUIREMENTS_GAP_AUDIT.md). EduPredict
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
