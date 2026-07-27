"""Reproducible, evidence-backed educational model training.

This module intentionally does not alter the Phase 1-7 prediction engine.  It
builds and registers verified training artifacts for the later prediction
integration phase.
"""

from __future__ import annotations

import hashlib
import io
import json
import platform
import sys
import threading
import uuid
from collections import Counter
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import GridSearchCV, StratifiedKFold, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from audit_service import add_event
from config import Config
from models import (
    AuditTrail,
    Dataset,
    IngestionJob,
    ModelVersion,
    StagedIngestionRow,
    TrainingJob,
    User,
)
from orm import session_scope
from storage import StorageError, get_storage


ALGORITHM = "RandomForestClassifier"
MODEL_NAME = "Educational Dropout Risk Classifier"
ACTIVE_JOB_STATUSES = {"queued", "running"}
TRAINING_STRATEGIES = {"baseline", "model_comparison"}
PROGRESS_TOTAL = 6
def _audit_training_event(session, job, action, event_status, severity="low", metadata=None):
    actor = session.get(User, job.requested_by_user_id) if job.requested_by_user_id else None
    dataset = session.get(Dataset, job.dataset_id) if job.dataset_id else None
    add_event(
        session,
        user_email=actor.email if actor else "system@edupredict.local",
        actor_user_id=actor.id if actor else None,
        actor_role=actor.role if actor else None,
        action=action,
        description=(
            f"{action} for {job.job_key} using dataset {job.dataset_id}; "
            f"target {job.target_column or 'not recorded'}."
        ),
        category="data_pipeline",
        event_status=event_status,
        severity=severity,
        entity_type="training_job",
        entity_id=job.job_key,
        entity_name=dataset.original_filename or dataset.name if dataset else job.job_key,
        job_id=job.job_key,
        metadata={
            "dataset_id": job.dataset_id,
            "dataset_name": (dataset.original_filename or dataset.name) if dataset else None,
            "target": job.target_column,
            "features": _json(job.features_json, []),
            "parameters": _json(job.parameters_json, {}),
            "training_strategy": job.training_strategy,
            **(metadata or {}),
        },
        notify_critical=event_status == "failed",
    )


TARGET_MAPPINGS = {
    "dropout_status": {
        "retained": 0,
        "not_dropped_out": 0,
        "active": 0,
        "dropped_out": 1,
        "dropout": 1,
        "dropped": 1,
    },
    "retention_status": {
        "retained": 0,
        "active": 0,
        "not_retained": 1,
        "notretained": 1,
        "dropped_out": 1,
        "dropout": 1,
    },
}
NUMERIC_FEATURES = [
    "age",
    "previous_score",
    "current_score",
    "failed_subjects",
    "assignment_completion_rate",
    "attendance_percentage",
    "lms_login_frequency",
    "average_session_duration",
    "engagement_score",
]
CATEGORICAL_FEATURES = ["gender", "course", "semester", "financial_support"]
FEATURES = NUMERIC_FEATURES + CATEGORICAL_FEATURES
_TRAINING_LOCK = threading.Lock()


class MLTrainingError(Exception):
    def __init__(self, code: str, message: str, status: int = 400, details=None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
        self.details = details or {}


def _utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _iso(value):
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat()


def _json(value, fallback):
    if not value:
        return fallback
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return fallback


def _dump(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False)


def _normalize_label(value):
    if value is None or (isinstance(value, float) and np.isnan(value)):
        return None
    return str(value).strip().lower().replace("-", "_").replace(" ", "_")


def _can_access_dataset(dataset: Dataset, user: dict) -> bool:
    return user.get("role") == "super_admin" or dataset.created_by_user_id == user.get("id")


def _safe_error_message(error: Exception) -> str:
    if isinstance(error, MLTrainingError):
        return error.message
    if isinstance(error, StorageError):
        return error.message
    return "Model training could not be completed. Review the dataset and storage status."


def _library_versions():
    return {
        "python": platform.python_version(),
        "numpy": np.__version__,
        "pandas": pd.__version__,
        "scikit_learn": sklearn.__version__,
        "joblib": joblib.__version__,
    }


def _load_dataset_rows(dataset_id: int, user: dict):
    with session_scope() as session:
        dataset = session.get(Dataset, dataset_id)
        if not dataset:
            raise MLTrainingError("DATASET_NOT_FOUND", "Dataset not found.", 404)
        if not _can_access_dataset(dataset, user):
            raise MLTrainingError("FORBIDDEN", "You cannot train from this dataset.", 403)
        if dataset.status != "completed":
            raise MLTrainingError(
                "DATASET_NOT_COMPLETED",
                "Only a completed two-step ingestion dataset can be used for training.",
                409,
            )
        job = session.scalar(
            select(IngestionJob)
            .where(
                IngestionJob.dataset_id == dataset_id,
                IngestionJob.status == "completed",
            )
            .order_by(IngestionJob.completed_at.desc(), IngestionJob.id.desc())
        )
        if not job:
            raise MLTrainingError(
                "VALIDATED_ROWS_NOT_FOUND",
                "No completed ingestion job is linked to this dataset.",
                422,
            )
        staged = list(
            session.scalars(
                select(StagedIngestionRow)
                .where(StagedIngestionRow.ingestion_job_id == job.id)
                .order_by(StagedIngestionRow.row_number)
            )
        )
        rows = [_json(row.normalized_data_json, {}) for row in staged]
        metadata = {
            "dataset_id": dataset.id,
            "dataset_name": dataset.name,
            "dataset_version": dataset.version,
            "ingestion_job_id": job.id,
            "dataset_checksum": dataset.validated_checksum or dataset.source_checksum or dataset.checksum,
            "source_kind": "validated_ingestion_rows",
            "storage_backend": dataset.storage_backend,
            "validated_storage_path": dataset.validated_storage_path,
        }
    if not rows:
        raise MLTrainingError(
            "VALIDATED_ROWS_NOT_FOUND", "The selected dataset has no validated rows.", 422
        )
    return rows, metadata


def _prepare_frame(rows, target_column: str):
    if target_column not in TARGET_MAPPINGS:
        raise MLTrainingError(
            "UNSUPPORTED_TARGET",
            "Choose dropout_status or retention_status as the target.",
            422,
            {"supported_targets": sorted(TARGET_MAPPINGS)},
        )
    frame = pd.DataFrame(rows)
    if target_column not in frame.columns:
        raise MLTrainingError(
            "MISSING_TARGET", f"The dataset does not contain {target_column}.", 422
        )

    raw_target = frame[target_column].map(_normalize_label)
    missing_target = int(raw_target.isna().sum() + (raw_target == "").sum())
    invalid = sorted(
        value for value in raw_target.dropna().unique() if value not in TARGET_MAPPINGS[target_column]
    )
    if missing_target:
        raise MLTrainingError(
            "MISSING_TARGET_VALUES",
            f"{missing_target} validated rows have no {target_column} value.",
            422,
            {"missing_target_rows": missing_target},
        )
    if invalid:
        raise MLTrainingError(
            "INVALID_TARGET_VALUES",
            f"The dataset contains unsupported {target_column} labels.",
            422,
            {"invalid_values": invalid},
        )

    for column in FEATURES:
        if column not in frame.columns:
            frame[column] = np.nan
    for column in NUMERIC_FEATURES:
        frame[column] = pd.to_numeric(frame[column], errors="coerce")
    for column in CATEGORICAL_FEATURES:
        frame[column] = frame[column].replace("", np.nan)

    target = raw_target.map(TARGET_MAPPINGS[target_column]).astype(int)
    if len(frame) < Config.ML_TRAINING_MIN_ROWS:
        raise MLTrainingError(
            "INSUFFICIENT_ROWS",
            f"At least {Config.ML_TRAINING_MIN_ROWS} validated rows are required for training.",
            422,
            {"actual_rows": len(frame), "minimum_rows": Config.ML_TRAINING_MIN_ROWS},
        )
    counts = target.value_counts().sort_index().to_dict()
    if len(counts) != 2:
        raise MLTrainingError(
            "ONE_CLASS_DATASET",
            "Training requires both retained and at-risk target classes.",
            422,
            {"class_distribution": {str(k): int(v) for k, v in counts.items()}},
        )
    if min(counts.values()) < 2:
        raise MLTrainingError(
            "INSUFFICIENT_CLASS_ROWS",
            "Each target class needs at least two rows for a stratified split.",
            422,
        )
    return frame[FEATURES].copy(), target, {
        "class_distribution": {str(key): int(value) for key, value in counts.items()},
        "missing_value_counts": {
            column: int(frame[column].isna().sum()) for column in FEATURES
        },
    }


def _build_preprocessor():
    numeric = Pipeline(
        [
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    try:
        encoder = OneHotEncoder(handle_unknown="ignore", sparse_output=False)
    except TypeError:  # scikit-learn < 1.2 compatibility
        encoder = OneHotEncoder(handle_unknown="ignore", sparse=False)
    categorical = Pipeline(
        [("imputer", SimpleImputer(strategy="most_frequent")), ("encoder", encoder)]
    )
    preprocessor = ColumnTransformer(
        [("numeric", numeric, NUMERIC_FEATURES), ("categorical", categorical, CATEGORICAL_FEATURES)],
        remainder="drop",
    )
    return preprocessor
def _classifier(algorithm):
    if algorithm == "LogisticRegression":
        return LogisticRegression(
            class_weight="balanced",
            random_state=Config.ML_TRAINING_RANDOM_STATE,
            max_iter=2000,
        )
    if algorithm == "DecisionTreeClassifier":
        return DecisionTreeClassifier(
            class_weight="balanced",
            random_state=Config.ML_TRAINING_RANDOM_STATE,
        )
    return RandomForestClassifier(
        n_estimators=Config.ML_TRAINING_N_ESTIMATORS,
        random_state=Config.ML_TRAINING_RANDOM_STATE,
        class_weight="balanced",
        n_jobs=1,
    )


def _build_pipeline(algorithm=ALGORITHM):
    return Pipeline([
        ("preprocessor", _build_preprocessor()),
        ("classifier", _classifier(algorithm)),
    ])


def _plain_parameters(parameters):
    return {
        key.split("classifier__", 1)[-1]: value
        for key, value in parameters.items()
    }


def _fit_model(x_train, y_train, strategy):
    if strategy == "baseline":
        pipeline = _build_pipeline(ALGORITHM)
        pipeline.fit(x_train, y_train)
        parameters = {
            "n_estimators": Config.ML_TRAINING_N_ESTIMATORS,
            "random_state": Config.ML_TRAINING_RANDOM_STATE,
            "class_weight": "balanced",
        }
        return pipeline, ALGORITHM, parameters, {
            "strategy": "baseline",
            "selection_metric": None,
            "cv_folds": None,
            "candidates": [],
        }

    minimum_class_rows = int(y_train.value_counts().min())
    cv_folds = min(Config.ML_TRAINING_CV_FOLDS, minimum_class_rows)
    if cv_folds < 2:
        raise MLTrainingError(
            "INSUFFICIENT_CV_ROWS",
            "Each training class needs at least two rows for model comparison.",
            422,
        )
    cross_validation = StratifiedKFold(
        n_splits=cv_folds,
        shuffle=True,
        random_state=Config.ML_TRAINING_RANDOM_STATE,
    )
    candidates = (
        ("LogisticRegression", {"classifier__C": [0.1, 1.0, 10.0]}),
        (
            "DecisionTreeClassifier",
            {
                "classifier__max_depth": [3, 6, None],
                "classifier__min_samples_split": [2, 5],
            },
        ),
        (
            "RandomForestClassifier",
            {
                "classifier__n_estimators": sorted({
                    max(50, Config.ML_TRAINING_N_ESTIMATORS // 2),
                    Config.ML_TRAINING_N_ESTIMATORS,
                }),
                "classifier__max_depth": [None, 8],
                "classifier__min_samples_split": [2, 5],
            },
        ),
    )
    fitted = []
    comparison = []
    for algorithm, grid in candidates:
        search = GridSearchCV(
            estimator=_build_pipeline(algorithm),
            param_grid=grid,
            scoring="f1_macro",
            cv=cross_validation,
            refit=True,
            n_jobs=1,
            error_score="raise",
            return_train_score=False,
        )
        search.fit(x_train, y_train)
        summary = {
            "algorithm": algorithm,
            "best_cv_macro_f1": float(search.best_score_),
            "best_parameters": _plain_parameters(search.best_params_),
            "cv_folds": cv_folds,
        }
        comparison.append(summary)
        fitted.append((summary["best_cv_macro_f1"], algorithm, search.best_estimator_, summary))
    fitted.sort(key=lambda item: (-item[0], item[1]))
    _, algorithm, pipeline, selected = fitted[0]
    return pipeline, algorithm, selected["best_parameters"], {
        "strategy": "model_comparison",
        "selection_metric": "cross_validated_macro_f1",
        "cv_folds": cv_folds,
        "candidates": sorted(comparison, key=lambda item: item["algorithm"]),
        "selected_algorithm": algorithm,
    }


def _preprocessing_snapshot(pipeline=None):
    transformed_count = None
    if pipeline is not None:
        transformed_count = len(
            pipeline.named_steps["preprocessor"].get_feature_names_out()
        )
    return {
        "numeric": {
            "columns": NUMERIC_FEATURES,
            "missing_values": "median imputation fitted on training rows only",
            "scaling": "standard scaling fitted on training rows only",
            "scaling_reason": "The shared preprocessing pipeline keeps linear and tree candidates comparable without data leakage.",
        },
        "categorical": {
            "columns": CATEGORICAL_FEATURES,
            "missing_values": "most-frequent imputation fitted on training rows only",
            "encoding": "one-hot encoding",
            "unknown_categories": "ignored at prediction time",
        },
        "derived_features": [],
        "data_leakage_control": "Preprocessing is fitted inside the pipeline on training folds only.",
        "transformed_feature_count": transformed_count,
    }


def _source_feature(transformed_name: str):
    name = transformed_name.split("__", 1)[-1]
    if name in NUMERIC_FEATURES:
        return name
    for column in CATEGORICAL_FEATURES:
        if name == column or name.startswith(column + "_"):
            return column
    return name


def _feature_importance(pipeline):
    names = pipeline.named_steps["preprocessor"].get_feature_names_out()
    classifier = pipeline.named_steps["classifier"]
    if hasattr(classifier, "feature_importances_"):
        values = np.asarray(classifier.feature_importances_, dtype=float)
    elif hasattr(classifier, "coef_"):
        values = np.mean(np.abs(np.asarray(classifier.coef_, dtype=float)), axis=0)
    else:
        values = np.zeros(len(names), dtype=float)
    aggregated = Counter()
    for name, value in zip(names, values):
        aggregated[_source_feature(str(name))] += abs(float(value))
    total = sum(aggregated.values())
    if total > 0:
        aggregated = Counter({
            name: value / total for name, value in aggregated.items()
        })
    return [
        {"feature": name, "importance": round(value, 10)}
        for name, value in sorted(aggregated.items(), key=lambda item: (-item[1], item[0]))
    ]


def _evaluate(pipeline, x_test, y_test):
    predicted = pipeline.predict(x_test)
    probabilities = pipeline.predict_proba(x_test)[:, 1]
    roc_auc = None
    if len(set(y_test.tolist())) == 2:
        roc_auc = float(roc_auc_score(y_test, probabilities))
    report = classification_report(
        y_test,
        predicted,
        labels=[0, 1],
        target_names=["retained", "at_risk"],
        output_dict=True,
        zero_division=0,
    )
    matrix = confusion_matrix(y_test, predicted, labels=[0, 1]).tolist()
    averages = {}
    for average in ("macro", "micro", "weighted"):
        averages[average] = {
            "precision": float(precision_score(y_test, predicted, average=average, zero_division=0)),
            "recall": float(recall_score(y_test, predicted, average=average, zero_division=0)),
            "f1_score": float(f1_score(y_test, predicted, average=average, zero_division=0)),
        }
    per_class = {
        label: {
            "precision": float(report[label]["precision"]),
            "recall": float(report[label]["recall"]),
            "f1_score": float(report[label]["f1-score"]),
            "support": int(report[label]["support"]),
        }
        for label in ("retained", "at_risk")
    }
    predicted_distribution = Counter(int(value) for value in predicted.tolist())
    warnings = []
    if per_class["at_risk"]["recall"] == 0:
        warnings.append("The held-out model missed every at-risk row; this version should not be activated for decision support.")
    if per_class["at_risk"]["precision"] == 0:
        warnings.append("The held-out model made no correct at-risk prediction.")
    if per_class["at_risk"]["support"] < 5:
        warnings.append("The held-out at-risk class has fewer than five rows, so its metrics are unstable.")
    return {
        "accuracy": float(accuracy_score(y_test, predicted)),
        "precision": per_class["at_risk"]["precision"],
        "recall": per_class["at_risk"]["recall"],
        "f1_score": per_class["at_risk"]["f1_score"],
        "roc_auc": roc_auc,
        "confusion_matrix": [[int(value) for value in row] for row in matrix],
        "classification_report": report,
        "per_class": per_class,
        "averages": averages,
        "predicted_class_distribution": {
            "retained": int(predicted_distribution.get(0, 0)),
            "at_risk": int(predicted_distribution.get(1, 0)),
        },
        "quality_warnings": warnings,
        "activation_recommended": (
            per_class["at_risk"]["recall"] > 0
            and per_class["at_risk"]["precision"] > 0
            and per_class["at_risk"]["support"] >= 2
        ),
    }


def _serialize_bytes(value):
    buffer = io.BytesIO()
    joblib.dump(value, buffer, compress=3)
    return buffer.getvalue()


def _next_version(session):
    verified = session.scalar(
        select(ModelVersion).where(ModelVersion.evidence_status == "verified").order_by(ModelVersion.id.desc())
    )
    if not verified:
        return "v2.0.1"
    try:
        patch = int(str(verified.version_id).rsplit(".", 1)[1]) + 1
    except (ValueError, IndexError):
        patch = verified.id + 1
    return f"v2.0.{patch}"


def _store_artifacts(version: str, pipeline, metadata: dict):
    storage = get_storage()
    health = storage.health_check(force=True)
    if health.get("status") not in {"connected", "local_demo"}:
        raise MLTrainingError(
            "MODEL_STORAGE_UNAVAILABLE",
            "The selected storage backend is unavailable; no model was registered.",
            503,
        )
    base = storage.paths.normalize(Config.ML_MODEL_BASE_PATH)
    directory = storage.paths.join(base, version)
    pipeline_path = storage.paths.join(directory, "pipeline.joblib")
    preprocessor_path = storage.paths.join(directory, "preprocessor.joblib")
    metadata_path = storage.paths.join(directory, "metadata.json")
    pipeline_bytes = _serialize_bytes(pipeline)
    preprocessor_bytes = _serialize_bytes(pipeline.named_steps["preprocessor"])
    pipeline_checksum = hashlib.sha256(pipeline_bytes).hexdigest()
    preprocessor_checksum = hashlib.sha256(preprocessor_bytes).hexdigest()
    metadata = {
        **metadata,
        "artifact_checksum": pipeline_checksum,
        "preprocessor_checksum": preprocessor_checksum,
        "artifact_storage_backend": health.get("selected_backend"),
        "artifact_storage_path": pipeline_path,
        "preprocessor_storage_path": preprocessor_path,
        "metadata_storage_path": metadata_path,
    }
    written = []
    try:
        storage.upload_bytes(pipeline_bytes, pipeline_path)
        written.append(pipeline_path)
        storage.upload_bytes(preprocessor_bytes, preprocessor_path)
        written.append(preprocessor_path)
        storage.upload_bytes((_dump(metadata) + "\n").encode("utf-8"), metadata_path)
        written.append(metadata_path)
        pipeline_integrity = storage.verify_checksum(pipeline_path, pipeline_checksum)
        preprocessor_integrity = storage.verify_checksum(preprocessor_path, preprocessor_checksum)
        if pipeline_integrity["integrity_status"] != "verified" or preprocessor_integrity["integrity_status"] != "verified":
            raise MLTrainingError(
                "MODEL_ARTIFACT_MISMATCH", "A stored training artifact failed checksum verification.", 409
            )
    except Exception:
        for path in reversed(written):
            try:
                if storage.exists(path):
                    storage.delete_path(path)
            except Exception:
                pass
        raise
    return {
        "backend": health.get("selected_backend"),
        "pipeline_path": pipeline_path,
        "preprocessor_path": preprocessor_path,
        "metadata_path": metadata_path,
        "pipeline_checksum": pipeline_checksum,
        "preprocessor_checksum": preprocessor_checksum,
        "artifact_size_bytes": len(pipeline_bytes),
    }


def _update_job_progress(job_key, stage, current, status=None):
    with session_scope() as session:
        job = session.scalar(select(TrainingJob).where(TrainingJob.job_key == job_key))
        if not job:
            return
        now = _utcnow()
        previous_status = job.status
        job.stage = stage
        job.progress_current = current
        job.progress_total = PROGRESS_TOTAL
        job.heartbeat_at = now
        job.updated_at = now
        if status:
            job.status = status
        if status == "running" and not job.started_at:
            job.started_at = now
        if status == "running" and previous_status != "running":
            _audit_training_event(
                session, job, "ML Training Started", "running",
                metadata={"stage": stage, "progress_current": current, "progress_total": PROGRESS_TOTAL},
            )


def _mark_job_failed(job_key: str, error: Exception):
    message = _safe_error_message(error)
    with session_scope() as session:
        job = session.scalar(select(TrainingJob).where(TrainingJob.job_key == job_key))
        if job:
            job.status = "failed"
            job.stage = "failed"
            job.error_message = message
            job.failure_code = getattr(error, "code", "TRAINING_FAILED")
            job.failure_details_json = _dump(getattr(error, "details", {}) or {})
            job.completed_at = _utcnow()
            job.heartbeat_at = job.completed_at
            job.updated_at = job.completed_at
            _audit_training_event(
                session, job, "ML Training Failed", "failed", "high",
                metadata={
                    "failure_code": job.failure_code,
                    "safe_error": message,
                    "failure_details": _json(job.failure_details_json, {}),
                },
            )
    return message


def create_training_job(
    dataset_id: int,
    target_column: str,
    user: dict,
    strategy: str = "baseline",
    job_key: str | None = None,
    queue_signal=None,
    lock_already_acquired: bool = False,
):
    strategy = str(strategy or "baseline").strip().lower()
    if strategy not in TRAINING_STRATEGIES:
        raise MLTrainingError(
            "UNSUPPORTED_TRAINING_STRATEGY",
            "Choose baseline or model_comparison.",
            422,
            {"supported_strategies": sorted(TRAINING_STRATEGIES)},
        )
    owns_lock = lock_already_acquired or _TRAINING_LOCK.acquire(blocking=False)
    if not owns_lock:
        raise MLTrainingError(
            "TRAINING_ALREADY_RUNNING",
            "Another model training job is queued or running.",
            409,
        )
    job_key = job_key or f"train-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}-{uuid.uuid4().hex[:10]}"
    try:
        # Access is checked before a job is written, so forbidden users cannot
        # create records against datasets they cannot inspect.
        rows, dataset_metadata = _load_dataset_rows(int(dataset_id), user)
        now = _utcnow()
        try:
            with session_scope() as session:
                active = session.scalar(
                    select(TrainingJob.id).where(TrainingJob.status.in_(ACTIVE_JOB_STATUSES)).limit(1)
                )
                if active:
                    raise MLTrainingError(
                        "TRAINING_ALREADY_RUNNING",
                        "Another model training job is queued or running.",
                        409,
                    )
                session.add(
                    TrainingJob(
                        job_key=job_key,
                        dataset_id=int(dataset_id),
                        requested_by_user_id=user["id"],
                        algorithm=ALGORITHM,
                        training_strategy=strategy,
                        target_column=target_column,
                        features_json=_dump(FEATURES),
                        parameters_json=_dump(
                            {
                                "n_estimators": Config.ML_TRAINING_N_ESTIMATORS,
                                "random_state": Config.ML_TRAINING_RANDOM_STATE,
                                "test_size": Config.ML_TRAINING_TEST_SIZE,
                                "class_weight": "balanced",
                                "strategy": strategy,
                            }
                        ),
                        dataset_checksum=dataset_metadata.get("dataset_checksum"),
                        random_state=Config.ML_TRAINING_RANDOM_STATE,
                        test_size=Config.ML_TRAINING_TEST_SIZE,
                        status="queued",
                        stage="queued",
                        progress_current=0,
                        progress_total=PROGRESS_TOTAL,
                        heartbeat_at=now,
                        created_at=now,
                        updated_at=now,
                    )
                )
                session.flush()
                queued_job = session.scalar(
                    select(TrainingJob).where(TrainingJob.job_key == job_key)
                )
                _audit_training_event(
                    session, queued_job, "ML Training Queued", "queued",
                    metadata={"stage": "queued", "training_strategy": strategy},
                )
        except IntegrityError as error:
            raise MLTrainingError(
                "TRAINING_ALREADY_RUNNING",
                "Another model training job is queued or running.",
                409,
            ) from error

        if queue_signal:
            queue_signal.set()
        _update_job_progress(job_key, "preparing_data", 1, status="running")

        try:
            features, target, data_summary = _prepare_frame(rows, target_column)
            x_train, x_test, y_train, y_test = train_test_split(
                features,
                target,
                test_size=Config.ML_TRAINING_TEST_SIZE,
                random_state=Config.ML_TRAINING_RANDOM_STATE,
                stratify=target,
            )
            _update_job_progress(job_key, "fitting_model", 2)
            pipeline, selected_algorithm, selected_parameters, comparison = _fit_model(
                x_train, y_train, strategy
            )
            _update_job_progress(job_key, "evaluating_model", 3)
            metrics = _evaluate(pipeline, x_test, y_test)
            metrics["model_comparison"] = comparison
            _update_job_progress(job_key, "generating_evidence", 4)
            importance = _feature_importance(pipeline)
            preprocessing = _preprocessing_snapshot(pipeline)
            versions = _library_versions()
            with session_scope() as session:
                version = _next_version(session)
            artifact_metadata = {
                "version": version,
                "model_name": MODEL_NAME,
                "algorithm": selected_algorithm,
                "dataset_id": int(dataset_id),
                "dataset_checksum": dataset_metadata.get("dataset_checksum"),
                "source_kind": dataset_metadata["source_kind"],
                "target": target_column,
                "features": FEATURES,
                "class_labels": {"0": "retained", "1": "at_risk"},
                "parameters": {
                    **selected_parameters,
                    "random_state": Config.ML_TRAINING_RANDOM_STATE,
                    "test_size": Config.ML_TRAINING_TEST_SIZE,
                    "class_weight": "balanced",
                    "strategy": strategy,
                },
                "metrics": metrics,
                "feature_importance": importance,
                "preprocessing": preprocessing,
                "model_comparison": comparison,
                "recommended_row_count": Config.ML_TRAINING_RECOMMENDED_ROWS,
                "train_row_count": len(x_train),
                "test_row_count": len(x_test),
                "total_row_count": len(features),
                "library_versions": versions,
                "trained_at": _iso(_utcnow()),
            }
            metrics["preprocessing"] = preprocessing
            metrics["dataset_coverage"] = {
                "actual_rows": len(features),
                "minimum_rows": Config.ML_TRAINING_MIN_ROWS,
                "recommended_rows": Config.ML_TRAINING_RECOMMENDED_ROWS,
                "status": (
                    "recommended_coverage"
                    if len(features) >= Config.ML_TRAINING_RECOMMENDED_ROWS
                    else "limited_evidence"
                ),
            }
            if len(features) < Config.ML_TRAINING_RECOMMENDED_ROWS:
                metrics["quality_warnings"].append("Dataset is below the configured recommended training row count.")
            _update_job_progress(job_key, "storing_artifacts", 5)
            artifact = _store_artifacts(version, pipeline, artifact_metadata)
            completed = _utcnow()
            with session_scope() as session:
                model = ModelVersion(
                    version_id=version,
                    accuracy=metrics["accuracy"],
                    precision=metrics["precision"],
                    recall=metrics["recall"],
                    f1_score=metrics["f1_score"],
                    roc_auc=metrics["roc_auc"],
                    trained_at=completed,
                    is_active=False,
                    dataset_id=int(dataset_id),
                    requested_by_user_id=user["id"],
                    model_name=MODEL_NAME,
                    algorithm=selected_algorithm,
                    target_column=target_column,
                    features_json=_dump(FEATURES),
                    parameters_json=_dump(artifact_metadata["parameters"]),
                    metrics_json=_dump(metrics),
                    confusion_matrix_json=_dump(metrics["confusion_matrix"]),
                    classification_report_json=_dump(metrics["classification_report"]),
                    feature_importance_json=_dump(importance),
                    class_labels_json=_dump({"0": "retained", "1": "at_risk"}),
                    train_row_count=len(x_train),
                    test_row_count=len(x_test),
                    total_row_count=len(features),
                    dataset_checksum=dataset_metadata.get("dataset_checksum"),
                    random_state=Config.ML_TRAINING_RANDOM_STATE,
                    test_size=Config.ML_TRAINING_TEST_SIZE,
                    artifact_storage_backend=artifact["backend"],
                    artifact_storage_path=artifact["pipeline_path"],
                    preprocessor_storage_path=artifact["preprocessor_path"],
                    metadata_storage_path=artifact["metadata_path"],
                    artifact_checksum=artifact["pipeline_checksum"],
                    preprocessor_checksum=artifact["preprocessor_checksum"],
                    artifact_size_bytes=artifact["artifact_size_bytes"],
                    library_versions_json=_dump(versions),
                    evidence_status="verified",
                )
                session.add(model)
                session.flush()
                job = session.scalar(select(TrainingJob).where(TrainingJob.job_key == job_key))
                job.model_version_id = model.id
                job.algorithm = selected_algorithm
                job.parameters_json = _dump(artifact_metadata["parameters"])
                job.metrics_json = _dump(metrics)
                job.row_count = len(features)
                job.class_distribution_json = _dump(data_summary["class_distribution"])
                job.library_versions_json = _dump(versions)
                job.artifact_storage_path = artifact["pipeline_path"]
                job.artifact_checksum = artifact["pipeline_checksum"]
                job.status = "completed"
                job.stage = "completed"
                job.progress_current = PROGRESS_TOTAL
                job.progress_total = PROGRESS_TOTAL
                job.failure_code = None
                job.failure_details_json = None
                job.completed_at = completed
                job.heartbeat_at = completed
                job.updated_at = completed
                _audit_training_event(
                    session, job, "ML Training Completed", "completed",
                    metadata={
                        "model_version": version,
                        "algorithm": selected_algorithm,
                        "artifact_checksum": artifact["pipeline_checksum"],
                        "train_row_count": len(x_train),
                        "test_row_count": len(x_test),
                        "metrics": metrics,
                    },
                )
            return get_training_job(job_key, user)
        except Exception as error:
            message = _mark_job_failed(job_key, error)
            if isinstance(error, MLTrainingError):
                error.details = {**error.details, "job_key": job_key, "status": "failed"}
                raise
            raise MLTrainingError(
                "TRAINING_FAILED", message, getattr(error, "status", 500),
                {"job_key": job_key, "status": "failed"},
            ) from error
    finally:
        _TRAINING_LOCK.release()


def enqueue_training_job(dataset_id, target_column, user, strategy="baseline"):
    if not _TRAINING_LOCK.acquire(blocking=False):
        raise MLTrainingError(
            "TRAINING_ALREADY_RUNNING",
            "Another model training job is queued or running.",
            409,
        )
    job_key = f"train-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}-{uuid.uuid4().hex[:10]}"
    signal = threading.Event()
    outcome = {}

    def worker():
        try:
            outcome["job"] = create_training_job(
                int(dataset_id),
                target_column,
                dict(user),
                strategy=strategy,
                job_key=job_key,
                queue_signal=signal,
                lock_already_acquired=True,
            )
        except Exception as error:
            outcome["error"] = error
            signal.set()

    thread = threading.Thread(
        target=worker,
        name=f"ml-training-{job_key}",
        daemon=True,
    )
    thread.start()
    if not signal.wait(timeout=30):
        raise MLTrainingError(
            "TRAINING_QUEUE_TIMEOUT",
            "The job could not be persisted within the queue timeout.",
            503,
            {"job_key": job_key},
        )
    if outcome.get("error"):
        raise outcome["error"]
    return get_training_job(job_key, user)


def serialize_job(job: TrainingJob):
    return {
        "id": job.id,
        "job_key": job.job_key,
        "dataset_id": job.dataset_id,
        "model_version_id": job.model_version_id,
        "requested_by_user_id": job.requested_by_user_id,
        "algorithm": job.algorithm,
        "training_strategy": job.training_strategy or "baseline",
        "target": job.target_column,
        "features": _json(job.features_json, []),
        "parameters": _json(job.parameters_json, {}),
        "metrics": _json(job.metrics_json, None),
        "dataset_checksum": job.dataset_checksum,
        "random_state": job.random_state,
        "test_size": job.test_size,
        "row_count": job.row_count,
        "class_distribution": _json(job.class_distribution_json, {}),
        "library_versions": _json(job.library_versions_json, {}),
        "artifact_storage_path": job.artifact_storage_path,
        "artifact_checksum": job.artifact_checksum,
        "status": job.status,
        "stage": job.stage or job.status,
        "progress": {
            "completed_steps": int(job.progress_current or 0),
            "total_steps": int(job.progress_total or PROGRESS_TOTAL),
            "lifecycle_percent": round(
                (int(job.progress_current or 0) / max(1, int(job.progress_total or PROGRESS_TOTAL))) * 100,
                2,
            ),
            "is_estimated": False,
        },
        "error": job.error_message,
        "failure_code": job.failure_code,
        "failure_details": _json(job.failure_details_json, {}),
        "created_at": _iso(job.created_at),
        "started_at": _iso(job.started_at),
        "completed_at": _iso(job.completed_at),
        "heartbeat_at": _iso(job.heartbeat_at),
        "updated_at": _iso(job.updated_at),
        "cancel_supported": False,
    }


def serialize_model(model: ModelVersion, include_details=True):
    verified = model.evidence_status == "verified" and bool(model.artifact_checksum)
    payload = {
        "id": model.id,
        "version": model.version_id,
        "model_name": model.model_name or "Legacy registry entry",
        "algorithm": model.algorithm if verified else None,
        "dataset_id": model.dataset_id,
        "target": model.target_column,
        "is_active": bool(model.is_active),
        "evidence_status": model.evidence_status or "legacy_unverified",
        "trained_at": _iso(model.trained_at),
        "metrics": _json(model.metrics_json, None) if verified else None,
        "train_row_count": model.train_row_count if verified else None,
        "test_row_count": model.test_row_count if verified else None,
        "total_row_count": model.total_row_count if verified else None,
        "artifact_storage_backend": model.artifact_storage_backend if verified else None,
        "artifact_storage_path": model.artifact_storage_path if verified else None,
        "artifact_checksum": model.artifact_checksum if verified else None,
    }
    if include_details:
        payload.update(
            {
                "features": _json(model.features_json, []) if verified else [],
                "parameters": _json(model.parameters_json, {}) if verified else {},
                "confusion_matrix": _json(model.confusion_matrix_json, None) if verified else None,
                "classification_report": _json(model.classification_report_json, None) if verified else None,
                "feature_importance": _json(model.feature_importance_json, []) if verified else [],
                "class_labels": _json(model.class_labels_json, {}) if verified else {},
                "roc_auc": model.roc_auc if verified else None,
                "dataset_checksum": model.dataset_checksum if verified else None,
                "random_state": model.random_state if verified else None,
                "test_size": model.test_size if verified else None,
                "preprocessor_storage_path": model.preprocessor_storage_path if verified else None,
                "metadata_storage_path": model.metadata_storage_path if verified else None,
                "preprocessor_checksum": model.preprocessor_checksum if verified else None,
                "artifact_size_bytes": model.artifact_size_bytes if verified else None,
                "library_versions": _json(model.library_versions_json, {}) if verified else {},
            }
        )
    return payload


def list_training_jobs(user: dict, limit=100):
    with session_scope() as session:
        query = select(TrainingJob).order_by(TrainingJob.created_at.desc()).limit(limit)
        if user.get("role") != "super_admin":
            query = query.where(TrainingJob.requested_by_user_id == user.get("id"))
        return [serialize_job(job) for job in session.scalars(query)]


def get_training_job(job_key: str, user: dict):
    with session_scope() as session:
        job = session.scalar(select(TrainingJob).where(TrainingJob.job_key == job_key))
        if not job:
            raise MLTrainingError("TRAINING_JOB_NOT_FOUND", "Training job not found.", 404)
        if user.get("role") != "super_admin" and job.requested_by_user_id != user.get("id"):
            raise MLTrainingError("FORBIDDEN", "You cannot access this training job.", 403)
        return serialize_job(job)


def list_models(user: dict | None = None):
    with session_scope() as session:
        query = select(ModelVersion).order_by(ModelVersion.trained_at.desc(), ModelVersion.id.desc())
        if user and user.get("role") != "super_admin":
            query = query.where(ModelVersion.requested_by_user_id == user.get("id"))
        return [
            serialize_model(model, include_details=False)
            for model in session.scalars(query)
        ]


def _enforce_model_access(model: ModelVersion, user: dict | None):
    if user and user.get("role") != "super_admin" and model.requested_by_user_id != user.get("id"):
        raise MLTrainingError("FORBIDDEN", "You cannot access this model version.", 403)


def get_model(version: str, user: dict | None = None):
    with session_scope() as session:
        model = session.scalar(select(ModelVersion).where(ModelVersion.version_id == version))
        if not model:
            raise MLTrainingError("MODEL_NOT_FOUND", "Model version not found.", 404)
        _enforce_model_access(model, user)
        return serialize_model(model, include_details=True)


def load_model_artifact(version: str):
    with session_scope() as session:
        model = session.scalar(select(ModelVersion).where(ModelVersion.version_id == version))
        if not model:
            raise MLTrainingError("MODEL_NOT_FOUND", "Model version not found.", 404)
        if model.evidence_status != "verified" or not model.artifact_storage_path or not model.artifact_checksum:
            raise MLTrainingError(
                "MODEL_NOT_VERIFIED", "This legacy model has no verified reproducible artifact.", 409
            )
        path = model.artifact_storage_path
        expected = model.artifact_checksum
    storage = get_storage()
    data = storage.read_bytes(path)
    actual = hashlib.sha256(data).hexdigest()
    if actual != expected:
        raise MLTrainingError(
            "MODEL_ARTIFACT_MISMATCH", "The model artifact checksum does not match its registry record.", 409
        )
    try:
        return joblib.load(io.BytesIO(data))
    except Exception as error:
        raise MLTrainingError(
            "MODEL_ARTIFACT_INVALID", "The verified model artifact could not be loaded.", 409
        ) from error


def get_model_artifact_download(version: str, user: dict | None = None):
    with session_scope() as session:
        model = session.scalar(select(ModelVersion).where(ModelVersion.version_id == version))
        if not model:
            raise MLTrainingError("MODEL_NOT_FOUND", "Model version not found.", 404)
        _enforce_model_access(model, user)
        if model.evidence_status != "verified" or not model.artifact_storage_path or not model.artifact_checksum:
            raise MLTrainingError("MODEL_NOT_VERIFIED", "This model has no verified downloadable artifact.", 409)
        path = model.artifact_storage_path
        expected = model.artifact_checksum
    data = get_storage().read_bytes(path)
    actual = hashlib.sha256(data).hexdigest()
    if actual != expected:
        raise MLTrainingError("MODEL_ARTIFACT_MISMATCH", "The model artifact checksum does not match its registry record.", 409)
    return {
        "bytes": data,
        "filename": f"edupredict-{version}-pipeline.joblib",
        "checksum": actual,
    }


def activate_model(version: str, user: dict):
    # Load and checksum-verify before making this registry version active.
    load_model_artifact(version)
    with session_scope() as session:
        model = session.scalar(select(ModelVersion).where(ModelVersion.version_id == version))
        _enforce_model_access(model, user)
        metrics = _json(model.metrics_json, {})
        if metrics.get("activation_recommended") is False:
            raise MLTrainingError(
                "MODEL_QUALITY_GATE_FAILED",
                "This model missed the quality gate for at-risk precision/recall and cannot be activated.",
                409,
                {"quality_warnings": metrics.get("quality_warnings", [])},
            )
        for current in session.scalars(select(ModelVersion).where(ModelVersion.is_active.is_(True))):
            current.is_active = False
        model.is_active = True
        add_event(
            session,
            user_email=user["email"],
            actor_user_id=user.get("id"),
            actor_role=user.get("role"),
            action="ML Model Activated",
            description=f"Verified training registry version {version} was activated.",
            category="data_pipeline",
            event_status="completed",
            severity="medium",
            entity_type="model",
            entity_id=version,
            entity_name=model.model_name or version,
            metadata={"dataset_id": model.dataset_id, "model_version": version},
            changed_fields={"is_active": {"old": False, "new": True}},
        )
    return get_model(version, user)


def list_training_datasets(user: dict):
    with session_scope() as session:
        query = select(Dataset).where(Dataset.status == "completed").order_by(Dataset.created_at.desc())
        if user.get("role") != "super_admin":
            query = query.where(Dataset.created_by_user_id == user.get("id"))
        datasets = list(session.scalars(query))
    result = []
    for dataset in datasets:
        entry = {
            "id": dataset.id,
            "name": dataset.name,
            "version": dataset.version,
            "row_count": dataset.valid_rows or dataset.row_count or 0,
            "checksum": dataset.validated_checksum or dataset.source_checksum or dataset.checksum,
            "eligible_targets": [],
            "target_errors": {},
            "feature_columns": FEATURES,
            "source_kind": "validated_ingestion_rows",
            "recommended_row_count": Config.ML_TRAINING_RECOMMENDED_ROWS,
            "coverage_status": (
                "recommended_coverage"
                if (dataset.valid_rows or dataset.row_count or 0) >= Config.ML_TRAINING_RECOMMENDED_ROWS
                else "limited_evidence"
            ),
        }
        try:
            rows, _metadata = _load_dataset_rows(dataset.id, user)
            columns = set().union(*(row.keys() for row in rows)) if rows else set()
            for target in TARGET_MAPPINGS:
                if target not in columns:
                    entry["target_errors"][target] = "Target column is missing."
                    continue
                try:
                    _prepare_frame(rows, target)
                    entry["eligible_targets"].append(target)
                except MLTrainingError as error:
                    entry["target_errors"][target] = error.message
            entry["eligible"] = bool(entry["eligible_targets"])
        except MLTrainingError as error:
            entry["eligibility_error"] = error.message
            entry["eligible"] = False
        result.append(entry)
    return result


def training_status(user: dict):
    storage = get_storage().health_check()
    jobs = list_training_jobs(user, limit=1)
    return {
        "algorithm": ALGORITHM,
        "model_name": MODEL_NAME,
        "features": FEATURES,
        "numeric_features": NUMERIC_FEATURES,
        "categorical_features": CATEGORICAL_FEATURES,
        "supported_targets": sorted(TARGET_MAPPINGS),
        "supported_strategies": sorted(TRAINING_STRATEGIES),
        "random_state": Config.ML_TRAINING_RANDOM_STATE,
        "test_size": Config.ML_TRAINING_TEST_SIZE,
        "minimum_rows": Config.ML_TRAINING_MIN_ROWS,
        "recommended_rows": Config.ML_TRAINING_RECOMMENDED_ROWS,
        "cv_folds": Config.ML_TRAINING_CV_FOLDS,
        "n_estimators": Config.ML_TRAINING_N_ESTIMATORS,
        "class_weight": "balanced",
        "storage_backend": storage.get("selected_backend"),
        "preprocessing": _preprocessing_snapshot(),
        "storage_status": storage.get("status"),
        "active_job": jobs[0] if jobs and jobs[0]["status"] in ACTIVE_JOB_STATUSES else None,
        "cancel_supported": False,
        "poll_interval_seconds": 2,
        "progress_semantics": "Completed lifecycle steps, not estimated model-fit percentage.",
        "prediction_integration_status": "active_model_pipeline_used_by_prediction_api",
        "role_access": {"administrator": "all jobs/datasets", "analyst": "owned datasets and jobs", "teacher": "forbidden", "student": "forbidden"},
    }
