"""Command-line entry point for genuine Phase 8 model training.

No data or metrics are generated here. The command uses a completed ingestion
dataset and the exact same service as the protected HTTP API.
"""

import argparse
import json

import database
from ml_training import service


def main():
    parser = argparse.ArgumentParser(description="Train a reproducible EduPredict baseline")
    parser.add_argument("--dataset-id", type=int, required=True)
    parser.add_argument(
        "--target", choices=sorted(service.TARGET_MAPPINGS), default="dropout_status"
    )
    parser.add_argument("--requested-by", required=True, help="Existing administrator/analyst email")
    parser.add_argument("--activate", action="store_true")
    args = parser.parse_args()

    user = database.get_user_by_email(args.requested_by)
    if not user or user.get("role") not in {"super_admin", "analyst", "analyst_agent"}:
        raise SystemExit("The requesting user must be an existing administrator or analyst.")
    job = service.create_training_job(args.dataset_id, args.target, user)
    result = {"job": job}
    if args.activate and job.get("model_version_id"):
        model = next(
            item for item in service.list_models() if item["id"] == job["model_version_id"]
        )
        result["active_model"] = service.activate_model(model["version"], user)
    print(json.dumps(result, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
