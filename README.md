# EduPredict

Predicts which students are at risk of falling behind, with a dashboard each for administrators, teachers, analysts and students.

![Administrator dashboard](docs/images/dashboard.jpg)

## Features

- Upload student data as CSV or XLSX, check it, then confirm it in one step
- Train and compare Logistic Regression, Decision Tree and Random Forest models with scikit-learn
- Predict the risk for one student or a whole dataset, with an explanation and alerts
- Every role sees only its own records
- Storage on Hadoop HDFS and a Python MapReduce job, when a Hadoop installation is running

## Tech stack

Flask, SQLAlchemy, SQLite and scikit-learn in the backend, React in the frontend, Hadoop for storage and MapReduce

## Documentation

- [How each part works](docs/IMPLEMENTATION_NOTES.md)
- [Demonstration guide](docs/DEMO_GUIDE.md)
- [Navigation and routes](docs/UI_NAVIGATION_AUDIT.md)
- [Audit logs](docs/AUDIT_LOGS.md)
- [Requirements that are still open](docs/REQUIREMENTS_GAP_AUDIT.md)

## Local setup

### Backend

```powershell
cd edupredict-backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py db upgrade
python manage.py seed-demo
python main.py
```

The backend listens on `http://127.0.0.1:5000` by default.

### Frontend

```powershell
cd edupredict-frontend
npm install
npm run dev
```

The frontend uses `http://localhost:5000/api` unless `VITE_API_URL` is set.

## Development-only demo accounts

These accounts are synthetic local data, not production credentials. Override the corresponding environment variables before running `python manage.py seed-demo` on any shared environment.

| Role | Email | Local default password | Environment variables |
| --- | --- | --- | --- |
| Administrator | `admin@edupredict.com` | `Admin@123` | `DEMO_ADMIN_EMAIL`, `DEMO_ADMIN_PASSWORD` |
| Teacher | `teacher@edupredict.com` | `Teacher@123` | `DEMO_TEACHER_EMAIL`, `DEMO_TEACHER_PASSWORD` |
| Student | `student@edupredict.com` | `Student@123` | `DEMO_STUDENT_EMAIL`, `DEMO_STUDENT_PASSWORD` |
| Analyst | `analyst@edupredict.com` | `Analyst@123` | `DEMO_ANALYST_EMAIL`, `DEMO_ANALYST_PASSWORD` |

The seed is deterministic and non-destructive: existing users and useful records are preserved. New user accounts and password changes require at least 12 characters with uppercase, lowercase, numeric, and special characters. The shorter legacy defaults above are accepted only for pre-seeded development accounts and should be changed for shared use.

## Authentication and authorization

- Passwords are stored as Werkzeug password hashes, never plaintext.
- JWTs have issuer, audience, issued-at, not-before, expiry, ID, and server-side token-version claims.
- `/api/auth/me` validates and refreshes the browser's cached user identity.
- `POST /api/auth/logout` revokes all currently issued tokens for the account.
- Password changes also revoke old tokens.
- Protected APIs reload the current account and role from the database; browser role values are only a navigation aid.
- Missing/invalid sessions return HTTP 401; authenticated users without a required role receive HTTP 403.

## Database workflow

SQLite remains the supported full-application database because many existing feature routes contain SQLite-specific SQL. `DATABASE_URL` currently supports SQLite URLs, for example:

```powershell
$env:DATABASE_URL = "sqlite:///C:/data/edupredict.db"
```

PostgreSQL is not advertised as a full runtime option yet: switching it on while legacy route queries remain would be unsafe. The new core data layer is SQLAlchemy-based so those routes can be ported incrementally in a later phase.

Useful commands:

```powershell
python manage.py db status
python manage.py db upgrade
python manage.py db backup .\backups\edupredict-before-change.db
python manage.py seed-demo
```

Migrations are versioned in `schema_migrations`, checksum-verified, additive, and transaction-wrapped. They add authentication lifecycle fields and the core entities `academic_records`, `lms_activity_records`, `datasets`, `ingestion_jobs`, `training_jobs`, `predictions`, `risk_alerts`, `notifications`, and `support_requests`. Existing `users`, `students`, attendance, model registry, and audit tables are preserved.

## Production configuration

Set at minimum:

```powershell
$env:APP_ENV = "production"
$env:SECRET_KEY = "a-long-random-secret-from-a-secret-manager"
$env:AUTO_SEED_DEMO_DATA = "false"
$env:CORS_ORIGINS = "https://your-frontend.example"
```

The backend refuses to start in production without `SECRET_KEY`. See [`edupredict-backend/.env.example`](edupredict-backend/.env.example) for the complete configuration contract.

## Tests

From `edupredict-backend`:

```powershell
python -m unittest discover -p "test_*.py"
```

From `edupredict-frontend`:

```powershell
npm run build
```


## More

The project with pictures: [sabasolves.com/projects/edupredict](https://sabasolves.com/projects/edupredict/)  
Other work and contact: [sabasolves.com](https://sabasolves.com)
