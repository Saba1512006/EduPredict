# Requirements Traceability

| Ingestion audit item | Implementation evidence |
| --- | --- |
| Row-level feedback | Persisted rejected-row JSON inspector and formula-safe CSV error log |
| Dataset provenance | Source, uploader, checksum and UTC timestamps returned by real APIs |
| Dataset versions | Migration 011 version group/number, previous link and change log |
| Bulk/API ingestion | Protected multipart `/api/datasets/validate-batch` with per-file results |
| Notifications | Controlled polling derives events from persisted job states |
| Preview/preprocessing | Backend preview and measured deterministic preprocessing log |
| Search/filter | Filename, status, source and date controls over authorized history |
| Role isolation | Administrator all history; analyst owner-only; teacher/student 403 |

| Phase 5 requirement | Implementation | Verification |
| --- | --- | --- |
| Secure CSV upload | `Config`, `validate_dataset_upload` | extension, MIME, size, empty, encoding, malformed tests |
| Deterministic normalization/aliases | `normalize_column_name`, `COLUMN_ALIASES` | alias/case/whitespace/BOM test |
| Row validation | `_validate_row` | numeric, percentage, ID, target and preview tests |
| Duplicate/existing policy | staged validation maps | duplicate and existing-conflict tests |
| Two-step flow | validate route + confirm route | no student write before confirm; confirm tests |
| Transaction rollback | `session_scope` + `_mark_job_failed` | forced second-row failure test |
| Rejected rows | `ingestion_rejected_rows` + JSON/CSV routes | JSON and formula-injection test |
| Persistent history | datasets/jobs detail/list APIs | history/detail test and live reload |
| Backend RBAC | token + ingestion role decorator + ownership | admin/analyst/teacher/student tests |
| Audit trail | transactional `AuditTrail` writes | audit creation test |
| Existing-data preservation | additive migration and isolated tests | baseline user/student assertions and development backup/count proof |
| Real frontend | `DatasetManagement.jsx`, `ingestionService.js` | production build and live browser workflow |

| Phase 6 requirement | Implementation | Verification |
| --- | --- | --- |
| Genuine WebHDFS | `HdfsStorageAdapter` with configured `InsecureClient` | mocked success/failure and opt-in real cycle |
| Honest backend states | factory and health schema | Mode A–C API and landing tests |
| Restricted Local Demo Storage | `LocalDemoStorageAdapter` | isolated list/read/write/move/delete tests |
| Path security | `LogicalPathPolicy` and resolved-root enforcement | traversal, null, drive, UNC, outside-base and root tests |
| Artifact integrity | temp writes, size and SHA-256 | adapter and ingestion artifact tests |
| Phase 5 integration | `storage/artifacts.py`, dataset fields/payload table | metadata, paths, failure and retry tests |
| Storage RBAC | role decorators and approved analyst roots | role/destructive-operation tests |
| No fake storage data | retired legacy routes and shared browser | unavailable listing and build/browser checks |
| Public snapshot resilience | credential-free storage health | disabled/unavailable/local overview tests |
| Existing data preservation | additive migration 005 and isolated suites | counts/hashes and development backup |

| Phase 7 requirement | Implementation | Verification |
| --- | --- | --- |
| Standalone deterministic mapper | `mapreduce/engagement_mapper.py` | CSV/JSON, validation and malformed-row tests |
| Deterministic reducer aggregation | `mapreduce/engagement_reducer.py` | multi-record exact aggregate tests |
| Genuine Streaming command | `build_hadoop_command`, `shell=False` runner | exact argv and injection tests; opt-in real integration |
| Honest local fallback | local mapper/sort/reducer execution | Local Simulation lifecycle/output test and visible UI warning |
| Persistent lifecycle | migration 006 and `MapReduceJob` | queued/running/final status, timestamps, retry and legacy tests |
| No fake success | return-code/output validation and verified flag | forced failure, unavailable Hadoop and legacy 410 tests |
| Phase 5/6 integration | completed dataset validated artifact and shared storage | output path/checksum/database tests |
| RBAC | token plus ingestion-role decorator | administrator/analyst allow; teacher/student deny tests |
| Frontend workflow | `MapReduceJobs.jsx`, `mapReduceService.js` | production build and live browser workflow |
| Real Hadoop claim control | explicit readiness and integration flag | real mode skipped unless genuine installation is available |

| Phase 8 requirement | Implementation | Verification |
| --- | --- | --- |
| Genuine pipeline | `ml_training/service.py` | real fit/evaluation tests |
| Imputation/encoding/scaling | training-fold median/mode, StandardScaler and one-hot preprocessing | missing/categorical/preprocessing assertions |
| Reproducibility | fixed split/state, `n_jobs=1`, persisted parameters | repeat-run metric equality |
| Genuine metrics | held-out per-class and macro/micro/weighted sklearn evaluation | metric/matrix/report assertions |
| Genuine comparison | GridSearchCV over logistic, decision-tree and random-forest candidates | selected-pipeline and CV evidence test |
| Artifact provenance/export | joblib, metadata, SHA-256 download, migrations 007/016 | load/predict/download/checksum test |
| Observable jobs | background worker, polling, persisted stages/heartbeat/failures | async lifecycle and failure tests |
| Lifecycle/concurrency | states, lock, partial unique index | conflict/failure tests |
| Version activation | checksum-before-activation | switch/tamper tests |
| No fake legacy evidence | suppression and retired static sources | legacy tests |
| RBAC/ownership | backend role and access policy | admin/analyst/student tests |
| Real frontend | shared training workspace/API service | build/live workflow |

| Phase 9 requirement | Implementation | Verification |
| --- | --- | --- |
| Active saved pipeline | checksum-verified `prediction/service.py` loader | missing/active model tests |
| Strict schema/probabilities | canonical validators and `predict_proba` | schema/range/probability tests |
| Single/batch persistence | migration 008 plus prediction provenance | single/batch/history tests |
| Risk policy | environment thresholds and normalized score | boundary tests |
| Explanations/disclaimer | aggregate importance evidence, no causal claim | response assertions |
| Alert lifecycle | recipients, unread/read/resolved fields and notes | lifecycle test |
| Duplicate suppression | student/model/recipient suppression window | repeated prediction test |
| Role/student scope | database student/class access | isolation/restriction tests |
| CSV export | role-scoped formula-safe UTF-8 output | export test |
| Real frontend | shared role-aware prediction and alert centre | build/live workflow |

| Phase 10 requirement | Implementation | Verification |
| --- | --- | --- |
| Real administrator facts | `dashboard.admin_dashboard` | DB-count and storage-degradation test |
| Teacher assignment scope | assignment/enrollment joins | exact authorized-ID test |
| Student personal isolation | linked profile projection | personal-record and cross-role tests |
| Analyst data/model operations | quality, storage, job and verified-model projection | focused API test |
| Honest event delivery | persisted event polling with cursor overlap | scoped delivery/cursor tests |
| Broken client removal | Socket.IO dependency removed; one polling timer | build, dependency search, console check |
| Empty/error states | shared role dashboard UI | role browser verification |
| Responsive dashboards | shared responsive cards/tables | 320/768/1024/1440 browser checks for all roles |
| Browser cleanliness | no console warnings/errors | four-role optimized-build workflow |

| Secure account-management requirement | Implementation | Verification |
| --- | --- | --- |
| Complete role profiles | additive migration 009 plus teacher/student/analyst metadata | focused create/list/update tests |
| Server-side validation | normalized email, unique IDs, password policy, bounded contact/date/text fields | invalid email/contact/password and duplicate tests |
| Backend permissions | role-permission projection from the database | teacher/student/analyst permission assertions |
| ML evidence integrity | latest persisted prediction and enrollment projection are read-only | directory response and UI build tests |
| Photo security | size, signature, MIME and generated-name validation | invalid and genuine PNG tests |
| Login evidence | recorded last-login and incremented login count | authentication regression tests |
| Audit metadata | creator/updater IDs, stable tracking ID and action audit trail | create/edit/status audit assertions |
| Historical preservation | required-reason soft deactivation, no hard-delete UI | deactivate/reactivate and database-count proof |
| Canonical departments | database-loaded, case-insensitively deduplicated options plus backend validation | dynamic-options and misspelling-rejection test |
| Recorded teacher classes | course/semester/section checkboxes persisted in `teacher_class_assignments` | assignment persistence test |
| Teacher/Analyst bulk accounts | two-step CSV validation and transactional confirmation, separate from educational ingestion | RBAC, alias, conflict, confirm and audit tests |
| Account CSV secrecy | password policy enforcement with password omitted from previews and audit | response leakage assertion |
| Dynamic Student references | migration 010 semester/status catalogues plus recorded departments | options API and invalid-value tests |
| Honest missing metrics | blank new-form values and nullable optional LMS/study fields | null-persistence test |
| Student lifecycle | Active/On Leave/Graduated/Withdrawn policy, current-student semantics and transition audit | lifecycle persistence/audit test |
| Account separation | lifecycle updates preserve `users.is_active`; deactivate/reactivate remains explicit | lifecycle access-preservation assertion |

| Requirements hardening | Implementation | Verification |
| --- | --- | --- |
| Brute-force resistance | persistent keyed-hash login windows, 429 and Retry-After | failure, clear-on-success and no-raw-identifier tests |
| Common spreadsheet formats | CSV plus content-parsed XLSX active worksheet | workbook validate/confirm persistence test |
| Near-real-time bridge | idempotent authenticated academic/LMS/attendance event ledger | schema, duplicate and role-scope tests |
| Missing-value handling | validation, nullable optional fields and ML imputation | ingestion and ML suites |
| Anomaly patterns | valid-range plus Tukey-IQR over recorded values | verified-evidence scan/list tests |
| Correlation analysis | paired Pearson, normality and Welch t-test via SciPy | analyst statistics tests |
| Course-demand trend | disclosed OLS trend over semester enrollments | trend evidence test |
| No fake Kafka/Spark | legacy telemetry returns HTTP 501 and empty evidence | no-fabricated-metrics test |
| External HDFS/Hadoop truth | adapter and command evidence determine runtime state | storage and MapReduce suites |
| Honest limitations | active-code gap matrix | REQUIREMENTS_GAP_AUDIT.md review |
