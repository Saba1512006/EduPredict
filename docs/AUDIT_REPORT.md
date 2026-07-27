# EduPredict Nexus Repository Audit

**Audit date:** 2026-07-13  
**Audited scope:** complete repository inspection plus implementation and verification through Phase 2  
**Repository root:** `EduPredict/`

## Executive summary

EduPredict Nexus is an existing Flask, SQLite, React/Vite, pandas and scikit-learn application. It is not an empty scaffold: it has 128 Flask route patterns, 45 SQLite tables, role-aware JWT decorators, a serialized `RandomForestClassifier`, single and batch prediction functions, and large admin, teacher, student and analyst portals.

The initial repository was not evaluation-ready. Several screens and API routes presented seeded, hardcoded or random Kafka, Spark, HDFS, model-training and dashboard values as live facts. The old public scorer used nested timers and a local arithmetic formula while claiming HDFS, MapReduce, Spark and Random Forest execution. The frontend also contained a Socket.IO client without a Socket.IO backend, 36 statically detectable frontend API paths without an exact backend route match, a fake offline-login token, insecure development defaults, and no migration framework.

Phase 2 now has a responsive, semantic public landing page backed by a tested public overview endpoint. It does not expose seeded model metrics as verified results. Missing dataset, alert and model-evaluation metadata is shown as `Not recorded`. The fake public Hadoop/ML scorer and fake offline-login success path were removed. The production frontend build, Python syntax checks, 26 backend tests, real login navigation, live public API loading, console checks and 320/768/1024/1440 responsive checks were completed.

This report does **not** claim that Phases 3–18 are complete.

## Status legend

- **Working and verified** — executed successfully during this audit.
- **Implemented but unverified** — code exists, but this audit did not establish correct end-to-end behavior.
- **Partially implemented** — some required behavior exists, with material gaps.
- **Mocked** — seeded, hardcoded, simulated or random output is presented by the current implementation.
- **Broken** — implementation exists but its known contract does not work.
- **Missing** — no implementation was found.
- **Optional external integration** — code depends on an external service that is not available in the audit environment.

## Repository structure inspected

```text
EduPredict/
├── docs/
│   └── AUDIT_REPORT.md
├── edupredict-backend/
│   ├── .idea/                     # IDE state; contains stale absolute paths
│   ├── uploads/
│   ├── academic_logic.py
│   ├── audit_logs.json
│   ├── config.py
│   ├── database.py
│   ├── dropout_model.pkl
│   ├── edupredict.db
│   ├── live_predictions.json
│   ├── main.py
│   ├── ml_engine.py
│   ├── requirements.txt
│   ├── routes.py
│   ├── student_dataset.csv
│   ├── test_analyst_api.py
│   ├── test_endpoints.py
│   ├── test_public_api.py
│   ├── test_teacher_api.py
│   └── train_model.py
├── edupredict-frontend/
│   ├── build/                     # older generated bundle
│   ├── dist/                      # Vite production output
│   ├── node_modules/
│   ├── public/
│   ├── src/
│   │   ├── components/            # legacy and shared dashboard implementations
│   │   ├── hooks/
│   │   ├── pages/                 # current public/admin/teacher/student/analyst routes
│   │   ├── services/
│   │   ├── store/
│   │   ├── styles/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package-lock.json
│   ├── package.json
│   └── vite.config.js
└── levelsSuper Admin admin@edupredict..txt  # plaintext demo credentials and local Hadoop notes
```

Generated folders and binary data were inventoried but not treated as source during text analysis.

## Actual architecture

| Area | Finding | Status | Evidence |
|---|---|---|---|
| Frontend | React 18, React Router 6, Vite 5, Zustand, Axios, TanStack, Recharts and Tabler Icons | Working and verified | `package.json`, `src/App.jsx`; Vite production build passed |
| Backend | Python Flask application with one `/api` blueprint | Working and verified | `main.py`, `routes.py`; endpoint tests passed |
| API style | JSON REST-style endpoints; 128 unique `@api.route` patterns | Partially implemented | decorator inventory in `routes.py`; inconsistent legacy and `/v1` naming |
| Authentication | Werkzeug password hashes, HS256 JWT, 24-hour expiry, database user reload and role decorators | Partially implemented | `database.py`, `routes.py:token_required`, `routes.py:role_required` |
| Database | Direct `sqlite3`, 45 tables, 28 explicit indexes, seed-on-start initialization | Partially implemented | `database.py`; inspected `edupredict.db` |
| ORM/migrations | No ORM and no migration tool; schema evolves through `CREATE TABLE` and ignored `ALTER TABLE` errors | Missing / Broken | `database.py:init_db` |
| Machine learning | Pickled scikit-learn `RandomForestClassifier` with four numeric inputs | Partially implemented | `dropout_model.pkl`, `ml_engine.py`, `train_model.py` |
| HDFS | `hdfs.InsecureClient` helpers and local JSON fallback | Optional external integration | `routes.py:get_hdfs_client`, `log_to_hdfs`; localhost HDFS timed out |
| Hadoop MapReduce | No mapper, reducer or Hadoop Streaming execution service | Missing | no mapper/reducer scripts or streaming command found |
| Real time | Frontend Socket.IO WebSocket client only | Broken | `realtimeService.js`; no Flask-SocketIO dependency/server/events |
| Tests | Python `unittest`; no configured frontend test runner or lint script | Partially implemented | four backend test modules; `package.json` scripts |
| Development commands | Backend: `python main.py`; frontend: `npm run dev` | Working and verified with prepared dependencies | Flask on 127.0.0.1:5000; Vite on 127.0.0.1:3000 |
| Production commands | Frontend: `npm run build`; no production WSGI command | Partially implemented | Vite build passed; Flask warns development server only |

## Database evidence

The inspected `edupredict.db` had 45 application tables and 28 explicit indexes. Key row counts at audit time were:

| Table | Rows | Notes |
|---|---:|---|
| `users` | 9 | Includes seeded demonstration users |
| `students` | 6 | Local student records |
| `teachers` | 1 | Seeded teacher |
| `analysts` | 1 | Seeded analyst |
| `student_enrollments` | 17 | Academic records exist |
| `attendance_records` | 75 | Used by teacher APIs |
| `model_versions` | 3 | Metrics are seeded/random legacy records, not artifact-linked evidence |
| `hadoop_jobs` | 3 | Includes simulated job records |
| `anomalies` | 4 | Seeded examples include Spark/Kafka claims |
| `analysis_results` | 56 | Statistical results persisted by analyst routes/tests |

Initialization is not a migration system. It silently ignores some `ALTER TABLE` failures and seeds extensive data during application import. A startup import can therefore mutate the configured database. Foreign keys are declared, but `PRAGMA foreign_keys=ON` was not found in `get_db_connection()`.

## Route and frontend contract audit

Static extraction found:

- 128 backend route patterns after Phase 2;
- 49 frontend API path patterns detectable from `api.*` and `fetch(...)` calls;
- 36 frontend paths without an exact normalized backend route match.

The unmatched paths include the service-layer contracts below. Some current pages bypass these services and call different routes directly, so these are contract defects rather than proof that every corresponding screen is broken.

```text
/v1/analyst/explore
/v1/analyst/hdfs/explore
/v1/analyst/pipeline/status
/v1/analyst/queries
/v1/analyst/stats/calculate
/v1/analyst/what-if
/v1/analysts
/v1/analysts/{param}
/v1/enrollments/{param}/courses
/v1/enrollments/{param}/courses/{param}
/v1/hadoop/actions/{param}
/v1/hadoop/nodes
/v1/hadoop/status
/v1/models
/v1/models/{param}/promote
/v1/permissions/roles
/v1/permissions/update
/v1/student/assignments
/v1/student/attendance
/v1/student/courses
/v1/student/document-requests
/v1/student/grades
/v1/student/predictive-insights
/v1/student/profile
/v1/student/support-feedback
/v1/students
/v1/students/{param}
/v1/system/audit-trail
/v1/system/metrics
/v1/teacher/attendance
/v1/teacher/gradebook/update
/v1/teacher/insights/{param}
/v1/teacher/leave-reviews
/v1/teacher/leave-reviews/{param}/decision
/v1/teachers
/v1/teachers/{param}
```

The central Axios client also accepted either a host-only `VITE_API_URL` or an `/api` URL without normalization. Browser verification showed `/public/platform-overview` returning 404 when the environment supplied a host-only value. `src/services/api.js` now normalizes the suffix once for all Axios services.

## Mock, random, hardcoded and placeholder audit

The required keyword scan matched 57 source/data files. `placeholder` is often a legitimate form attribute, so matches were manually interpreted rather than automatically labelled defective.

### Material fabricated or simulated behavior still present

- `routes.py:submit_hadoop_job_endpoint` selects random statuses/durations and stores the result as a Hadoop job.
- `routes.py:train_model_version_endpoint` generates random accuracy, precision and recall and stores them as a trained model version.
- Analyst Kafka, Spark, HDFS overview/browser, ingestion timeline and several institutional endpoints return static infrastructure facts.
- `get_analyst_dashboard_kpis` returns hardcoded HDFS capacity, Kafka lag, Spark job count, MongoDB pool values and freshness text.
- `database.py` seeds model-performance snapshots, anomalies and infrastructure narratives that are not derived from connected systems.
- `notificationStore.js` starts with fake Hadoop/MapReduce/model-drift notifications.
- Multiple legacy dashboards contain hardcoded totals, charts, feature weights and student profiles.
- `StudentManager.js` and legacy `UserManagement.js` explicitly calculate mock student profiles/statistics.
- `AdvisorChatbot.jsx` returns a hardcoded model accuracy and drift statement.
- `train_model.py` creates deterministic synthetic data and uploads to a hardcoded localhost HDFS user. Synthetic data is acceptable for a demo only when clearly labelled; it is not production training evidence.

### Fabricated behavior removed in Phase 2

- The old public scorer no longer uses timers and a local formula while claiming NameNode, HDFS, MapReduce, Spark and Random Forest execution.
- Login no longer grants a hardcoded `mock-jwt-token-edu` when the backend is unavailable.
- Landing-page model metrics are not read from unverified seeded registry values.
- Spark and Kafka are not presented as active technologies on the new public page.

## Authentication and security observations

| Requirement | Status | Evidence / issue |
|---|---|---|
| Password hashing | Working and verified | Werkzeug hashes; credential tests passed |
| JWT expiry | Working and verified at code level | `exp` set to 24 hours |
| Protected routes | Partially implemented | decorators exist; tested teacher ownership 403 |
| Backend role authorization | Partially implemented | many routes decorated; not every route has a role test |
| Current-user endpoint | Working and verified by code/test imports | `/api/auth/me` |
| Frontend protected routes | Partially implemented | `ProtectedRoute.jsx` maps legacy role names |
| Login redirect | Working and browser-verified after Phase 2 repair | role map now targets `/admin`, `/teacher`, `/student`, `/analyst` |
| Logout | Frontend token removal exists | no token revocation list |
| Secret management | Broken | source contains a predictable default `SECRET_KEY` |
| CORS | Broken for production | `CORS(app)` allows all origins |
| Credential storage | Broken | demo passwords exist in `database.py`, `LoginPage.jsx`, tests and the root plaintext note |
| Error disclosure | Partially implemented | many endpoints return `str(e)` in HTTP 500 responses |
| Login rate limiting | Missing | no limiter or lockout found |
| Upload safety | Broken / partial | extension-only CSV check, no size limit, overwrites `student_dataset.csv` |
| Path safety | Unverified | HDFS paths and file-serving routes need targeted traversal tests |

Security hardening is Phase 3/13 work and was intentionally not expanded during this Phase 2 implementation.

## Machine-learning audit

### Verified

- `dropout_model.pkl` loads as `RandomForestClassifier` in the prepared runtime.
- The classifier exposes feature importance for attendance, study hours, previous GPA and LMS logins.
- Existing single and batch prediction unit tests pass.
- Batch input checks for the four required feature columns.

### Partial or defective

- The model artifact is a raw pickle, not a preprocessing/model pipeline.
- No trustworthy metadata file links model version, dataset, split, metrics, library versions and artifact hash.
- `train_model.py` creates synthetic features and a target with a formula, then saves a raw classifier.
- `/api/models/train` does not execute `train_model.py`; it generates random metrics and does not save a newly trained artifact.
- Precision, recall, F1, confusion matrix, ROC-AUC, classification report and reproducible metadata are absent from the genuine training script.
- Prediction returns a class label and a heuristic projected GPA, but not calibrated probability, normalized risk score, model version or stored explanation.
- When the model is unavailable, batch prediction defaults every record to safe instead of failing clearly.
- Tests produced scikit-learn warnings because predictions use arrays without fitted feature names.

The Phase 2 public endpoint therefore returns real artifact class/feature importance but deliberately leaves evaluation metrics and training date empty.

## Hadoop/HDFS and real-time audit

### HDFS

`routes.py` has a real `InsecureClient`, append/read helpers and local JSON fallback. During tests, `localhost:9870` timed out and audit writes fell back locally. The integration is classified **Optional external integration**, not healthy.

Material gaps:

- default HDFS user is hardcoded as `Saba` and comments/stale IDE files mention `msami`;
- business logic contains `/user/hdfs/edupredict/...` paths;
- no central `HDFS_ENABLED`, base path or local-demo-mode setting;
- analyst HDFS browser/metadata routes return simulated trees and blocks;
- no safe service abstraction with the requested operations;
- no mapper, reducer or Hadoop Streaming runner;
- stored legacy job records include random/simulated execution.

### Socket.IO

`socket.io-client` and `realtimeService.js` attempt WebSocket-only connections. Flask-SocketIO is not in `requirements.txt`, no Socket.IO server initialization exists, and no backend notification event handlers were found. This is **Broken** and should be replaced or implemented in Phase 11.

## Dashboard data audit

| Portal | Status | Evidence |
|---|---|---|
| Administrator | Mocked / partially implemented | current dashboard renders hardcoded totals, Hadoop health and ML charts; browser login works |
| Teacher | Working and verified for tested routes; other screens unverified | 12 teacher API tests passed including ownership denial |
| Student | Partially implemented / mocked | protected screens exist; legacy component contains local simulation and random ticket IDs; service routes mismatch backend |
| Analyst | Mixed | 6 analyst API tests passed, but many returned values are seeded/static infrastructure claims |

The presence of a page or button was not counted as proof of a real backend workflow.

## Requirements status by phase

| Phase | Status | Audit classification and evidence |
|---:|---|---|
| 1. Repository audit | **Working and verified** | repository, routes, services, database, ML, HDFS, real-time, mocks, tests, builds and browser behavior inspected; this report created |
| 2. Professional landing page | **Working and verified** | new semantic landing page, source-labelled public endpoint, honest empty/error/loading states, real stack, roles, pipeline, model transparency, docs/support, footer and responsive QA |
| 3. Authentication/authorization | **Partially implemented** | hashing/JWT/decorators exist; defaults, rate limiting, broad CORS, full role tests and credential handling remain |
| 4. Database/data model | **Partially implemented** | large SQLite schema exists; no ORM/PostgreSQL/migrations/reliable controlled seeding |
| 5. Data ingestion | **Partially implemented** | basic CSV upload and batch prediction exist; validation, preview, duplicate/invalid/rejected-row workflow and job history missing |
| 6. Real HDFS | **Optional external integration / partially implemented** | client helpers exist; cluster unavailable; fake browser/status data and hardcoded paths/users remain |
| 7. Genuine MapReduce | **Missing** | no mapper/reducer, streaming job service, status API or local simulation implementation |
| 8. Real ML pipeline | **Partially implemented / mocked training API** | artifact and script exist; API training random, metadata and complete metrics missing |
| 9. Single/batch prediction | **Partially implemented** | protected endpoints and tests exist; probabilities, persistence, history, exports and model-not-available behavior incomplete |
| 10. Role dashboards | **Partially implemented / mocked** | many screens and some tested APIs; admin and analyst infrastructure facts are hardcoded |
| 11. Real time/notifications | **Broken / mocked** | orphan Socket.IO client and seeded notification store |
| 12. Optional Kafka/Spark | **Mocked** | hardcoded endpoints/pages present them as active despite no dependencies or service clients |
| 13. Security/integrity | **Partially implemented** | hashing, JWT and parameterized SQL exist; secrets, CORS, uploads, rate limits, errors and paths need work |
| 14. Observability/health | **Missing / mocked** | no truthful composite health endpoint; dashboards return static healthy values |
| 15. Testing | **Partially implemented** | 26 backend tests pass; missing frontend tests and much of required backend coverage |
| 16. Documentation | **Partially implemented** | this audit and frontend README exist; requested architecture/API/Hadoop/ML/demo/user/developer/traceability docs missing |
| 17. One-command development | **Missing** | no project start scripts or environment preflight |
| 18. Final verification | **Not started** | depends on completion of later phases and real/simulated labelled Hadoop workflows |

## Phase 2 implementation evidence

### Files created

- `docs/AUDIT_REPORT.md`
- `edupredict-backend/test_public_api.py`
- `edupredict-frontend/src/pages/public/LandingPage.css`
- `edupredict-frontend/src/services/landingService.js`

### Files modified

- `edupredict-backend/routes.py`
- `edupredict-frontend/src/pages/public/LandingPage.jsx`
- `edupredict-frontend/src/pages/public/LoginPage.jsx`
- `edupredict-frontend/src/services/api.js`
- `edupredict-frontend/src/App.jsx`
- generated `edupredict-frontend/dist/` build output

### API route added

`GET /api/public/platform-overview`

It returns only non-sensitive facts with source notes:

- count of SQLite student records that have all four model inputs;
- explicit unavailable states for persistent risk alerts and dataset ingestion history;
- active registry label marked `registry_only`;
- real current artifact class and feature importance;
- no accuracy/precision/recall/F1/training date when reproducible artifact-linked metadata is absent;
- explicit SQLite storage and unverified HDFS integration status.

### UI/UX verification

- sticky header with every required destination available at desktop or in the mobile menu;
- hero CTAs route to the real login page;
- actual live application snapshot uses the public API;
- loading skeleton, backend-error state, retry action and honest empty states;
- capability maturity labels prevent optional/planned systems from appearing live;
- semantic `header`, `nav`, `main`, `section`, `article`, lists, definition lists and footer;
- skip link, labelled navigation, expanded-state mobile menu and visible focus styles;
- no horizontal overflow at 320, 768, 1024 or 1440 pixels;
- reduced-motion handling;
- no emoji application icons on the new landing page;
- no generic decorative gradient on the new landing page;
- mobile navigation exposes Platform, Capabilities, Architecture, Documentation, Sign In and Access Portal;
- live preview showed 5 complete local records, the Random Forest classifier, registry-only version and real artifact feature importance in the isolated browser database.

## Commands and results

Commands were run from the relevant backend/frontend directories. The temporary Python dependency target was outside the repository.

```powershell
# Required keyword and URL/route scans
rg -n -i --glob '!node_modules/**' --glob '!dist/**' --glob '!build/**' \
  "mock|dummy|fake|random|hardcoded|TODO|FIXME|localhost|Saba|msami|example data|placeholder" .

# Python syntax
python -m py_compile routes.py main.py database.py ml_engine.py academic_logic.py

# Backend dependencies for this audit only
python -m pip install --target "$env:TEMP\edupredict_codex_deps" -r requirements.txt

# Backend tests
python -m unittest -v test_public_api.py
python -m unittest -v test_endpoints.py
python -m unittest -v test_teacher_api.py test_analyst_api.py

# Frontend
npm run build

# Local verification servers
python main.py
node node_modules\vite\bin\vite.js --host 127.0.0.1 --port 3000
```

Results:

- Python syntax: **passed**.
- New public API tests: **2 passed**.
- Existing backend diagnostic tests: **6 passed**.
- Existing teacher/analyst API tests: **18 passed**.
- Backend total: **26 passed, 0 failed**.
- Vite production build: **passed**, 7,842 modules transformed.
- Browser landing API: **200**, verified data rendered.
- Browser login: real admin authentication reached `/admin`.
- Responsive checks: **320, 768, 1024 and 1440 passed with no horizontal overflow**.
- Mobile menu and risk-prediction CTA: **verified**.

Warnings not hidden:

- Vite reports a main JavaScript chunk above 500 kB; route-level code splitting is not implemented.
- Tests report deprecated `datetime.utcnow()` usage.
- scikit-learn warns that prediction arrays do not include fitted feature names.
- HDFS localhost connection attempts timed out and used the local fallback.
- The Flask command is a development server, not a production WSGI deployment.

## Recommended next work

Stop at this Phase 2 boundary. The safest next increment is Phase 3 only:

1. move secrets and demo credentials to environment-controlled development seeding;
2. add a CORS allowlist, login rate limiting and consistent production-safe errors;
3. add role-denial tests for every portal family;
4. remove or disable remaining mocked login/dashboard status paths;
5. decide whether to remove Socket.IO now or implement it later in Phase 11;
6. preserve the current database while introducing a migration plan before Phase 4.

Hadoop, MapReduce, ML retraining and the remaining dashboards should not be declared complete until their later phases are implemented and verified.

## Phase 7 remediation update

Phase 7 now supplies standalone deterministic Python mapper/reducer programs, a
safe Hadoop Streaming argv runner, persistent job evidence, protected APIs and
an honest Local MapReduce Simulation. The old random Hadoop submission routes
return 410 and historical simulated rows are labelled `legacy_unverified`.
Local Simulation is not presented as Hadoop. Genuine Hadoop remains unverified
unless the opt-in real Streaming test contacts an actual installation, returns
zero, and reads its HDFS output. Machine-learning retraining, Spark and Kafka
remain outside Phase 7.
