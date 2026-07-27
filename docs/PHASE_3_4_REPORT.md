# Phase 3 and Phase 4 implementation report

## Phase 3 — authentication and RBAC

Implemented:

- Environment-driven authentication configuration with a mandatory production secret.
- Werkzeug password hashing plus a centralized policy for all newly created and changed passwords.
- Signed JWTs with expiry, issuer, audience, subject, issued-at, not-before, unique ID, and token-version claims.
- Database-backed token revocation for logout and password changes.
- A safe `/api/auth/me` response that excludes password hashes and internal token data.
- Backend role checks that use the database account on every request, not the role stored by the browser or embedded in a token.
- Consistent authentication error codes with HTTP 401/403 semantics.
- Frontend startup verification through `/auth/me`, secure logout API integration, and 401/403 redirects.
- Development-only demo credentials documented in the root README and removed from quick-login source presets.
- Automated cross-role access, token expiry/revocation, password policy, and safe identity tests.

## Phase 4 — database and migration foundation

The existing SQLite database contains a large, working domain schema and useful demo data, so it was preserved rather than replaced.

Implemented:

- SQLAlchemy 2.x declarative models for authentication and the recommended core data entities.
- Session/transaction helper with rollback behavior and SQLite foreign-key enforcement.
- Additive migrations tracked in `schema_migrations` with checksums and applied timestamps.
- Authentication lifecycle columns on `users`: `updated_at`, `is_active`, `token_version`, and `last_login_at`.
- New core tables with primary keys, foreign keys, unique constraints, indexes, and timestamps: `academic_records`, `lms_activity_records`, `datasets`, `ingestion_jobs`, `training_jobs`, `predictions`, `risk_alerts`, `notifications`, and `support_requests`.
- Migration, status, backup, and deterministic demo-seed commands in `manage.py`.
- SQLite `DATABASE_URL` support while keeping `DATABASE_PATH` compatibility.
- Automated idempotency, schema, foreign-key, data-preservation, and transaction rollback tests.

PostgreSQL was not enabled for the full application because the inspected legacy feature routes still use SQLite-specific placeholders, functions, and conflict syntax. The ORM foundation prepares an incremental port without claiming unsafe compatibility.
