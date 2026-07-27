"""Read-only Phase 9 database, model, prediction, and alert verifier."""

import argparse
import hashlib
import json
import sqlite3
from pathlib import Path

from config import Config


TABLES = (
    "users", "students", "datasets", "ingestion_jobs", "model_versions",
    "training_jobs", "predictions", "risk_alerts", "schema_migrations",
)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--database")
    args = parser.parse_args()
    path = Path(args.database or Config.get_sqlite_path()).resolve()
    with sqlite3.connect(path) as connection:
        existing = {row[0] for row in connection.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        counts = {table: connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] if table in existing else None for table in TABLES}
        active_model = connection.execute(
            "SELECT version_id, artifact_checksum FROM model_versions WHERE is_active=1 AND evidence_status='verified' ORDER BY id DESC LIMIT 1"
        ).fetchone() if "model_versions" in existing else None
        risk_distribution = dict(connection.execute(
            "SELECT risk_level, COUNT(*) FROM predictions GROUP BY risk_level"
        ).fetchall()) if "predictions" in existing else {}
        alert_statuses = dict(connection.execute(
            "SELECT status, COUNT(*) FROM risk_alerts GROUP BY status"
        ).fetchall()) if "risk_alerts" in existing else {}
    print(json.dumps({
        "database": path.name,
        "database_sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "counts": counts,
        "active_model": {"version": active_model[0], "artifact_checksum": active_model[1]} if active_model else None,
        "risk_distribution": risk_distribution,
        "alert_statuses": alert_statuses,
    }, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
