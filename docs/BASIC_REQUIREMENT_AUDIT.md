# EduPredict Basic Requirement and Hardcoding Audit

Last updated: 2026-07-18

Scope: routes currently registered in `App.jsx`, the role dashboards, their
backend APIs, and the dashboard recommendations supplied for evaluation.
Dormant legacy files are listed separately and are not treated as live features.

## Admin dashboard recommendation status

| Requirement | Result | Evidence / behavior |
| --- | --- | --- |
| Dataset source details | Implemented | Dataset name, actual `source_type`, original filename, uploader, rows, ingestion/storage state and timestamp come from `/api/dashboards/admin`. |
| Excel/LMS labels | Verified with limits | CSV and XLSX active-worksheet uploads use the real validator. LMS CSV/XLSX exports are accepted; no vendor API connector is claimed. |
| MapReduce job monitoring | Implemented | Real status, mode, dataset, input/output counts, start/end time and stored error/warning are shown. |
| Training job monitoring | Implemented | Real status, algorithm, dataset, rows, start/end time and stored error are shown. |
| Progress bars | Honest lifecycle only | Queued/running/finished-or-failed stages are shown. No estimated percentage is invented. |
| Prediction drill-down | Implemented | Latest per-student prediction details include student, group, risk category/score, probability, model and timestamp with a link to full history/export. |
| Dashboard filters | Implemented | Time range, actual dataset source, course/department and risk level filter the relevant charts and tables. Headline cards remain clearly labelled all-time totals. |
| Auto refresh | Already implemented | Controlled polling refreshes every 30 seconds and the API-generated timestamp is visible. Persisted events also trigger refresh. |
| Alerts | Implemented | Severity, student, group, recorded reason, state, recipient role and timestamp are visible with a link to resolution actions. |
| Audit trail | Implemented as a separate page | `/admin/audit` reads the canonical database `audit_trail` through a protected, paginated API. It shows actor, role, category, action, affected-record description, timestamp and audit persistence state. Create, edit, deactivate/reactivate, login, ingestion and other already-audited actions are searchable. “Recorded” describes existence of the audit row, not an invented outcome. |
| Clickable cards | Implemented | Users, students, datasets, predictions, MapReduce and training cards route to their real management/history pages. |
| Documentation shortcuts | Implemented honestly | Public documentation, dataset requirements, prediction evidence and the repository practical-guide path are available. No video link is shown because no video artifact exists. |

## Hardcoding findings in active routes

- Dashboard counts, datasets, jobs, predictions, alerts, service health and audit
  rows are returned by authenticated backend APIs and the database.
- Chart status labels, risk categories, colors, filter choices and page wording
  are presentation constants. They are not telemetry.
- Recharts tooltips and the new filters operate on backend-returned records.
- The refresh timestamp is returned by the backend; it is not a fixed date.
- No `Math.random`, random metric generator, mock response or fixed KPI value was
  found in the active dashboard route tree.
- The AI Advisor no longer states invented GPA, attendance or LMS correlations.

## Dormant legacy hardcoding still present in the repository

These files/routes are not registered as active navigation in the cleaned
`App.jsx`, but should not be presented during evaluation as working features:

- `pages/admin/AcademicStructure.jsx`: local example terms/courses.
- `pages/admin/UserManagement/ExamsTab.jsx`: example exam rows.
- `pages/teacher/Schedule.jsx`: fixed timetable rows.
- `pages/teacher/Assignments.jsx`: fixed assignment rows.
- `pages/teacher/CourseMaterials.jsx`: fixed material rows.
- legacy report generation endpoints are retired with honest 501 responses.

They remain outside active navigation to preserve working Phase 1-10 code while
avoiding false claims. Converting them into live features needs dedicated ORM,
RBAC, CRUD APIs and tests; simply displaying their example arrays would be a
mock implementation.

## Genuine remaining product gaps

- CSV and XLSX active worksheets are verified. Legacy XLS and a direct
  vendor-specific LMS connector remain unsupported.
- Authenticated JSON events are synchronous database processing, not a
  Kafka/Spark distributed stream.
- Genuine HDFS and Hadoop Streaming require external Hadoop installation and a
  running WebHDFS service. The application reports unavailable when absent.
- No video-demo artifact is included.
- Controlled polling is the verified event strategy; the UI does not claim a
  websocket connection.
- Job runners do not publish trustworthy intermediate percentages, so the UI
  shows state stages instead of fake numeric progress.

## Verification commands

```powershell
cd edupredict-backend
.\.venv\Scripts\python.exe -m unittest test_dashboards.py -v
.\.venv\Scripts\python.exe -m unittest test_auth_security.TestAuthenticationSecurity.test_admin_audit_page_uses_real_database_records_and_is_role_protected -v
.\.venv\Scripts\python.exe -m unittest discover -q

cd ..\edupredict-frontend
npm run verify:navigation
npm run build
```
