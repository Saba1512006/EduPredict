"""Read-only Phase 8 verification helper for database and model evidence."""

import argparse
import hashlib
import json
import sqlite3
from pathlib import Path

from config import Config


TABLES = (
    "users",
    "students",
    "academic_records",
    "attendance_records",
    "lms_activity_records",
    "datasets",
    "ingestion_jobs",
    "training_jobs",
    "model_versions",
    "schema_migrations",
)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--database")
    parser.add_argument("--model-version")
    args = parser.parse_args()
    path = Path(args.database or Config.get_sqlite_path()).resolve()
    with sqlite3.connect(path) as connection:
        counts = {
            table: connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
            for table in TABLES
        }
        model_columns = {
            row[1] for row in connection.execute("PRAGMA table_info(model_versions)")
        }
        if "evidence_status" in model_columns:
            models = connection.execute(
                "SELECT version_id, evidence_status, is_active FROM model_versions ORDER BY id"
            ).fetchall()
        else:
            models = [
                (version, "pre_phase8_unverified", active)
                for version, active in connection.execute(
                    "SELECT version_id, is_active FROM model_versions ORDER BY id"
                ).fetchall()
            ]
    result = {
        "database": str(path.name),
        "counts": counts,
        "database_sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "models": models,
    }
    if args.model_version:
        import pandas as pd
        from ml_training import service

        model = service.load_model_artifact(args.model_version)
        rows, metadata = service._load_dataset_rows(
            service.get_model(args.model_version)["dataset_id"],
            {"id": 1, "role": "super_admin"},
        )
        prediction = model.predict(pd.DataFrame(rows)[service.FEATURES].head(1))
        result["artifact_verification"] = {
            "version": args.model_version,
            "loaded_class": model.__class__.__name__,
            "prediction_for_first_validated_row": int(prediction[0]),
            "source_kind": metadata["source_kind"],
        }
    print(json.dumps(result, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
