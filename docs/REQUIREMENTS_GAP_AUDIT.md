# EduPredict Requirements Gap Audit

Last verified: 2026-07-18

This audit describes the active application and backend evidence. It does not
treat hidden legacy screens, synthetic test fixtures, Local Demo Storage, or a
local MapReduce simulation as production functionality.

## Current requirement matrix

| Requirement | Status | Verified implementation | Honest limitation |
| --- | --- | --- | --- |
| Authentication and authorization | Complete | Password hashing, issuer/audience JWT validation, database role checks, revocation, soft deactivation, audit logs, and persistent hashed login lockout counters | Production still requires a strong private SECRET_KEY and HTTPS at the hosting layer |
| Historical data ingestion | Complete for CSV/XLSX | Two-step validation/confirmation, row errors, aliases, previews, rejected downloads, checksums, versions, batches, CSV and active-worksheet XLSX | Legacy XLS is not supported |
| LMS/education source coverage | Partial | CSV/XLSX LMS exports and authenticated JSON educational events use the same real database | No vendor-specific LMS OAuth/API connector is configured |
| HDFS storage | Implemented; runtime dependent | Genuine WebHDFS adapter, path boundary, checksums, artifact integration, health status | HDFS is connected only when the external NameNode/WebHDFS service succeeds |
| Parallel batch processing | Implemented; runtime dependent | Standalone mapper/reducer and genuine Hadoop Streaming argv execution | Distributed success is claimed only after a real Hadoop job; local simulation is opt-in and explicitly labelled |
| Near-real-time educational processing | Partial but genuine | POST /api/stream/events validates, idempotently records, and synchronously projects academic, LMS, and attendance events; dashboard updates read persisted events | This is not Kafka, Spark Streaming, or a distributed message broker |
| Student-risk ML | Complete baseline | Reproducible scikit-learn preprocessing plus RandomForest, held-out metrics, versioned checksum-verified artifacts, activation and prediction | Retraining is manually started |
| Course-demand analysis | Partial | Genuine ordinary least-squares semester enrollment trend at /api/v1/analyst/stats/time-series | It is a transparent baseline trend, not a registered production ML model |
| Anomaly detection | Complete baseline | Deterministic valid-range and Tukey IQR scan over recorded values; verified evidence is separated from legacy rows | No multivariate or streaming anomaly model |
| Correlation/trend statistics | Complete baseline | Paired Pearson correlation, normality tests, Welch t-test, retention overlap, course/semester aggregates and demand trend use recorded database values | Association is not presented as causation |
| Dashboards and visualization | Complete for active routes | Role-scoped React dashboards and Recharts load active APIs | Hidden legacy pages are not part of the active product |
| Notifications and alerts | Complete with polling | Persistent risk alerts, read/resolve workflow, thresholds and controlled polling | No WebSocket/SSE push or email/SMS gateway |
| Feedback and support | Complete | Student support submission and administrator support inbox persist tickets and audit actions | External helpdesk integration is not configured |

## No-fabrication corrections

The following legacy responses were removed or replaced:

- static Kafka topic/lag data now returns 501 KAFKA_STREAMING_NOT_IMPLEMENTED;
- static Spark jobs now returns 501 SPARK_PROCESSING_NOT_IMPLEMENTED;
- simulated attendance heatmaps now aggregate real session marks;
- fake retention, cohort, course and semester values now use recorded rows;
- unrecorded program completion/placement metrics return an honest 501;
- simulated report URLs and generated-report history were retired;
- hardcoded correlation, normality and t-test p-values now use SciPy;
- fixed forecast arrays now use recorded enrollment counts and a disclosed linear method;
- query-builder scan size is no longer invented;
- teacher anomaly fallback rows were removed;
- legacy anomaly rows default to legacy_unverified and are hidden from the normal verified feed.

## New additive migrations

- 013 persistent_login_rate_limits: keyed-hash failure counters and lock expiry.
- 014 educational_event_ingestion: idempotent event ledger and processing evidence.
- 015 anomaly_evidence_status: separates verified calculations from legacy rows.

All three migrations are additive. They do not drop, reseed, or replace users,
students, datasets, jobs, predictions, or existing history.

## Remaining work for a literal full-spec claim

A literal full-spec claim still requires external or new subsystems:

1. configure and prove a real HDFS write/read/move/delete cycle;
2. configure and prove a real Hadoop Streaming job;
3. add a real Kafka/Spark Streaming deployment if distributed stream processing
   is mandatory;
4. build vendor-specific LMS/API connectors with real credentials;
5. promote course-demand forecasting into a versioned trained-model registry if
   the evaluator requires it to be an ML artifact rather than a statistical
   trend;
6. add scheduled retraining and a real push/email/SMS notification provider.

Until those exist, the UI and documentation must retain the limitation labels
above.

