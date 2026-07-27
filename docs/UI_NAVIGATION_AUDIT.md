# UI Navigation Audit

This audit covers the Aptech submission navigation cleanup. It deliberately changes the active demonstration surface, not the database, backend architecture, model, migrations, or verified Phase 1–10 workflows.

## Audit findings

- The former icon-only sidebars exposed 55 links, including 11 paths that were not registered in `App.jsx`.
- Dashboard links incorrectly used `/admin/dashboard`, `/teacher/dashboard`, `/student/dashboard`, and `/analyst/dashboard`; the actual dashboards are `/admin`, `/teacher`, `/student`, and `/analyst`.
- Several visible screens contained static records, local-only mutations, mock fallbacks, or unsupported later-phase telemetry.
- Storage/HDFS, training/model, and predictions/alerts each had duplicate visible aliases.
- The header's global search contained hardcoded shortcuts to broken routes and no real search result source.
- The profile menu generated invalid role paths such as `/super_admin/settings` and `/analyst_agent/settings`.
- The public landing page always showed sign-in actions, even when a backend-verified session existed.
- Protected-route login redirects did not retain the intended path, and the wildcard route silently returned users to `/`.
- The shared layout had no usable mobile drawer and did not expose labels when the sidebar was expanded.

## Final active navigation matrix

| Role | Navigation label | Route | Page component | Status | Action |
| --- | --- | --- | --- | --- | --- |
| Public | Home | `/` | `LandingPage` | Repair | Verify saved JWT with `/api/auth/me`; show one session-appropriate portal action. |
| Public | Sign In | `/login` | `LoginPage` | Repair | Return to an intended authorized route after login; otherwise use the role dashboard. |
| Administrator | Dashboard | `/admin` | `AdminDashboard` | Keep | Real Phase 10 dashboard facts. |
| Administrator | Users | `/admin/users` | `AdminDirectory` | Repair | Read-only real faculty/analyst directory; no mock fallback. |
| Administrator | Students | `/admin/users/students` | `AdminDirectory` | Repair | Read-only real student directory; no calculated fake risk. |
| Administrator | Data Ingestion | `/admin/datasets` | `DatasetManagement` | Keep | Phase 5 validation, confirmation, rejection, and history workflow. |
| Administrator | Storage | `/admin/storage` | `HadoopHub` / `StorageBrowser` | Keep | Honest HDFS/Local Demo Storage state. |
| Administrator | MapReduce | `/admin/mapreduce` | `MapReduceJobs` | Keep | Hadoop Streaming or labelled local simulation jobs. |
| Administrator | Model Training | `/admin/training` | `MLModelRegistry` | Keep | Genuine Phase 8 training and version records. |
| Administrator | Predictions & Risk Alerts | `/admin/predictions` | `AlertsNotifications` / `PredictionCenter` | Merge | Predictions, alerts, history, and export share one working centre. |
| Analyst | Dashboard | `/analyst` | `AnalystDashboard` | Keep | Real Phase 10 quality/pipeline/model facts. |
| Analyst | Data Ingestion | `/analyst/datasets` | `DatasetManagement` | Keep | Authorized Phase 5 workflow. |
| Analyst | Storage | `/analyst/storage` | `HDFSObservatory` / `StorageBrowser` | Keep | Honest selected storage adapter. |
| Analyst | MapReduce | `/analyst/mapreduce` | `MapReduceJobs` | Keep | Real job history and labelled execution mode. |
| Analyst | Model Training | `/analyst/training` | `MLModelCenter` | Keep | Genuine training jobs, metrics, versions, and activation. |
| Analyst | Batch Predictions | `/analyst/predictions` | `PredictiveWorkspace` / `PredictionCenter` | Keep | Single/batch prediction history and CSV export. |
| Teacher | Dashboard | `/teacher` | `TeacherDashboard` | Keep | Assignment-scoped Phase 10 facts. |
| Teacher | My Students | `/teacher/classes` | `MyClasses` | Repair | Replaced static class cards with backend-assigned courses and a real roster workflow. |
| Teacher | Attendance | `/teacher/attendance` | `AttendanceManagement` | Repair | Replaced the blank/crashing mock sheet with read-only assignment-scoped attendance evidence. |
| Teacher | Student Performance | `/teacher/gradebook` | `Gradebook` | Repair | Replaced editable mock marks with persisted GPA, attendance, and engagement facts for authorized students. |
| Teacher | Predictions & Risk Alerts | `/teacher/insights` | `MLInsights` | Keep | Authorized student prediction history and interventions. |
| Student | Dashboard | `/student` | `StudentDashboard` | Keep | Personal-only Phase 10 summary. |
| Student | My Academic Record | `/student/profile` | `AcademicProfile` | Repair | Replaced hardcoded identity with `/api/dashboards/student`. |
| Student | My Attendance | `/student/attendance` | `AttendanceTracker` | Repair | Replaced static courses with personal attendance records. |
| Student | My Risk & Prediction | `/student/insights` | `PredictiveInsights` | Keep | Personal model result and disclaimer. |
| Student | Notifications | `/student/notifications` | `Notifications` | Repair | Replaced fake inbox entries with personal notifications and alerts. |
| Authenticated | Public Website | `/` | Shared sidebar/header action | Repair | Client-side navigation preserves the JWT and does not call logout. |
| Authenticated | Logout | `/login` after API logout | Shared sidebar/profile action | Keep | Backend token invalidation followed by local credential removal. |

## Registered but intentionally hidden routes

These files and registrations remain to preserve project history. They are not in the active evaluator navigation because they are duplicate, legacy, mock-heavy, or outside the focused demonstration.

| Role | Routes | Status | Action |
| --- | --- | --- | --- |
| Administrator | `/admin/hadoop` | Duplicate | Hidden; canonical storage route is `/admin/storage`. |
| Administrator | `/admin/model`, `/admin/ml-models` | Duplicate | Hidden; canonical training route is `/admin/training`. |
| Administrator | `/admin/alerts` | Duplicate | Hidden; merged into `/admin/predictions`. |
| Administrator | `/admin/reports`, `/admin/exams`, `/admin/fees`, `/admin/calendar`, `/admin/monitor`, `/admin/security`, `/admin/settings`, `/admin/audit` | Mock/legacy or not required | Removed from active navigation; files preserved. |
| Teacher | `/teacher/assignments`, `/teacher/reports`, `/teacher/communication`, `/teacher/schedule`, `/teacher/materials`, `/teacher/leave`, `/teacher/evaluations`, `/teacher/settings` | Outside focused demo or legacy | Removed from active navigation; files preserved. |
| Student | `/student/courses`, `/student/grades`, `/student/assignments`, `/student/schedule`, `/student/documents`, `/student/support`, `/student/settings` | Static/legacy or not required | Removed from active navigation; files preserved. |
| Analyst | `/analyst/studio`, `/analyst/population`, `/analyst/pipeline`, `/analyst/anomalies`, `/analyst/reports`, `/analyst/toolkit`, `/analyst/insights`, `/analyst/export` | Mock-heavy, later-phase, or redundant | Removed from active navigation; verified export remains in Prediction Center. |
| Analyst | `/analyst/models`, `/analyst/ml-center` | Duplicate | Hidden; canonical training route is `/analyst/training`. |
| Analyst | `/analyst/workspace` | Duplicate | Hidden; canonical prediction route is `/analyst/predictions`. |
| Analyst | `/analyst/hdfs` | Duplicate | Hidden; canonical storage route is `/analyst/storage`. |

## Safe redirects for obsolete links

| Old path | Destination | Reason |
| --- | --- | --- |
| `/admin/dashboard` | `/admin` | Canonical dashboard. |
| `/admin/monitoring` | `/admin` | Broken sidebar alias; system facts are on the dashboard. |
| `/teacher/dashboard` | `/teacher` | Canonical dashboard. |
| `/teacher/ml-insights` | `/teacher/insights` | Canonical risk route. |
| `/teacher/messages` | `/teacher` | Removed mock/legacy navigation. |
| `/teacher/leave-review` | `/teacher` | Removed legacy navigation. |
| `/teacher/evaluation` | `/teacher` | Removed legacy navigation. |
| `/student/dashboard` | `/student` | Canonical dashboard. |
| `/analyst/dashboard` | `/analyst` | Canonical dashboard. |
| `/analyst/explore` | `/analyst/datasets` | Removed mock exploration shortcut. |
| `/analyst/stats` | `/analyst` | Removed mock statistical toolkit shortcut. |

## Shared navigation behavior

- Desktop sidebar: expanded by default, grouped section labels, persistent collapse preference, and correct active-route highlighting.
- Mobile sidebar: drawer below 900 px, Escape/overlay close, and automatic close after route selection.
- Header: Dashboard, Public Website, authorized notification/risk destination, verified user name/role, and a profile menu with only working actions.
- Breadcrumb: canonical dashboard root plus one meaningful feature label; the teacher roster includes `Dashboard > My Students > Student Roster`.
- Unknown routes: a real Page Not Found screen with Dashboard and Public Website actions for verified users.
- Unauthorized routes: an Access Denied screen; the session is preserved and restricted content is never rendered.
- Public-site return: a saved token is verified using `/api/auth/me` before the role-dashboard button is rendered.
- Intended route: unauthenticated protected requests store `location.pathname`; login accepts it only when it matches the backend-returned role prefix.

## Intentionally unavailable or excluded

The cleanup does not present Spark, Kafka, fake cluster telemetry, synthetic backup downloads, offline user mutations, or static system audit/report pages as active features. Genuine HDFS remains dependent on a separately configured real Hadoop service; Local Demo Storage remains labelled as such. Hidden routes can be revisited only when their backend contracts and browser workflows are genuinely verified.

## Focused verification

Run:

```powershell
cd edupredict-frontend
npm run verify:navigation
npm run build
```

`verify:navigation` checks role aliases, dashboard destinations, route registration for every visible item, duplicate/legacy conflicts, intended-route retention, public-site actions, explicit 403/404 pages, and mobile drawer styles without introducing a new test framework.

## Final verification record

- Focused navigation contract: 4 roles, 24 visible routes, and 11 safe legacy redirects passed.
- Browser inventory: every one of the 24 visible role routes was opened in the optimized build; none was blank after the two browser-discovered defects were repaired.
- Browser-discovered fixes: `/admin/users/students` now selects the student view; Teacher Attendance no longer crashes on missing form imports; Teacher classes, attendance, performance, and roster now use persisted backend facts instead of static rows.
- Session checks: all four roles completed Dashboard → Public Website → role Dashboard without re-login; protected reload completed backend verification; logout revoked the session; safe intended-route return opened `/student/notifications` after login.
- Route-state checks: authenticated unknown route showed Page Not Found; cross-role route showed Access Denied without logout.
- Responsive checks: 320 and 768 px used the closing mobile drawer; 1024 and 1440 px showed the full 252 px sidebar with no hamburger. No tested viewport had page-level horizontal overflow.
- Console and API evidence: the final clean browser passes recorded zero project-owned console errors; backend access logs for active navigation contained successful 2xx requests and no navigation-caused 404/500 response.
- Backend suite: `Ran 101 tests in 36.009s` — `OK (skipped=2)`; the skipped tests require explicitly enabled real Hadoop/HDFS services.
- Python syntax: `compileall` exited 0.
- Production build: Vite transformed 7,560 modules and built successfully in 21.88 seconds. The existing large-chunk advisory remains a non-blocking optimization note.
