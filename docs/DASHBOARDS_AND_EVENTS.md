# Phase 10 Role Dashboards and Event Updates

Phase 10 replaces active dashboard mockups with read-only projections of the
application database and the existing Phase 5-9 services. It does not create a
second source of truth and does not add a database migration.

## Role scope

- **Administrator** sees aggregate users/students, datasets, ingestion,
  selected storage health, MapReduce records and modes, active verified model
  evidence, training jobs, latest-per-student prediction risk, alerts and the
  recorded audit trail.
- **Teacher** sees only students reachable through
  `teacher_class_assignments` and `student_enrollments`. Attendance outcomes,
  engagement fields, latest predictions, recipient alerts, history and logged
  interventions are restricted to that scope.
- **Student** is resolved from the authenticated account's `user_id` (with the
  account email only as a legacy-safe fallback). The response contains only
  that profile's academic, attendance, engagement, prediction, alert and
  notification records. Recommendations are deterministic guidance from
  recorded fields, not causal model claims.
- **Analyst** sees aggregate dataset quality, ingestion history, selected
  storage, MapReduce lifecycle/mode, verified model metrics and feature
  importance, prediction distribution and authenticated export locations. It
  does not return a student directory.

Administrators can inspect the administrator projection. Teacher, student and
analyst endpoints enforce their respective database roles; a frontend role or
URL cannot expand access.

## Controlled polling

There is no Flask-SocketIO server in this project. The unused Socket.IO client
was removed. The selected strategy is authenticated controlled polling:

1. `GET /api/dashboard/events?after=<ISO-8601>` reads persisted final-state
   ingestion, storage, MapReduce, training, risk-alert and personal
   notification records.
2. Events have deterministic IDs such as `ingestion:2:completed`; the client
   de-duplicates these IDs.
3. The server returns `next_cursor` and overlaps the cursor by two seconds to
   avoid losing same-second commits. Client ID de-duplication absorbs repeats.
4. Only one polling timer and one in-flight request are allowed. Auth failures
   stop polling. Transient errors retry after 30 seconds without a connection
   loop or fabricated notification.
5. Operational events are visible to administrators and analysts. Teachers
   receive their own recipient alerts. Students receive only events for their
   linked profile and personal notifications.

Defaults are configured with:

```env
DASHBOARD_POLL_SECONDS=15
DASHBOARD_EVENT_LIMIT=50
DASHBOARD_EVENT_INITIAL_LOOKBACK_SECONDS=60
DASHBOARD_EVENT_CURSOR_OVERLAP_SECONDS=2
```

Dashboards also refresh their read projection every 30 seconds and immediately
after a delivered persisted event. A manual refresh remains available.

## API

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/dashboards/admin` | Administrator operational facts |
| GET | `/api/dashboards/teacher` | Assignment-scoped teacher facts |
| GET | `/api/dashboards/student` | Linked personal student facts |
| GET | `/api/dashboards/analyst` | Aggregate data/model operations facts |
| GET | `/api/dashboard/events` | Role-filtered controlled polling feed |

All routes require the existing bearer token. Invalid cursors return 400,
missing authentication 401, and invalid roles 403. Storage failure is rendered
as unavailable without failing database-backed dashboard facts.

## Verification

```powershell
python -m unittest test_dashboards.py -v
python -m unittest discover -v
python -m compileall -q .
cd ..\edupredict-frontend
npm.cmd run build
```

The browser verification covers administrator, teacher, student and analyst at
320, 768, 1024 and 1440 pixel widths, along with console error inspection.
