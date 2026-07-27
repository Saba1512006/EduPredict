"""Verified single/batch predictions backed by the active Phase 8 pipeline.

Predictions are decision-support evidence. Explanations deliberately describe
model inputs and aggregate feature importance without claiming causation.
"""

from __future__ import annotations

import csv
import io
import json
import uuid
from datetime import datetime, timedelta, timezone

import numpy as np
import pandas as pd
from sqlalchemy import func, or_, select

import database
from config import Config
from ml_training import service as training_service
from models import (
    AuditTrail,
    Dataset,
    IngestionJob,
    ModelVersion,
    Prediction,
    RiskAlert,
    StagedIngestionRow,
    Student,
    User,
)
from orm import session_scope


DISCLAIMER = (
    "This prediction is decision-support information, not a definitive outcome or "
    "a causal explanation. Academic staff should review current context and speak "
    "with the student before taking action."
)
ANALYST_ROLES = {"analyst", "analyst_agent"}
STAFF_ROLES = {"super_admin", "faculty_teacher", *ANALYST_ROLES}


class PredictionError(Exception):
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


def _student_for_user(user: dict):
    with session_scope() as session:
        return session.scalar(select(Student.student_id).where(Student.user_id == user.get("id")))


def _teacher_student_ids(teacher_id: int):
    connection = database.get_db_connection()
    try:
        rows = connection.execute(
            """
            SELECT DISTINCT se.student_id
            FROM student_enrollments se
            JOIN teacher_class_assignments tca
              ON tca.course_code = se.course_code
             AND tca.semester_id = se.semester_id
             AND (tca.section = se.section OR tca.section IS NULL OR se.section IS NULL)
            WHERE tca.teacher_id = ?
            """,
            (teacher_id,),
        ).fetchall()
        return {row["student_id"] for row in rows}
    finally:
        connection.close()


def _teacher_recipients(student_id: str):
    connection = database.get_db_connection()
    try:
        rows = connection.execute(
            """
            SELECT DISTINCT u.id, u.role
            FROM teacher_class_assignments tca
            JOIN student_enrollments se
              ON tca.course_code = se.course_code
             AND tca.semester_id = se.semester_id
             AND (tca.section = se.section OR tca.section IS NULL OR se.section IS NULL)
            JOIN users u ON u.id = tca.teacher_id
            WHERE se.student_id = ? AND u.is_active = 1
            """,
            (student_id,),
        ).fetchall()
        return [(int(row["id"]), row["role"]) for row in rows]
    finally:
        connection.close()


def _visible_student_ids(user: dict):
    role = user.get("role")
    if role == "super_admin" or role in ANALYST_ROLES:
        return None
    if role == "faculty_teacher":
        return _teacher_student_ids(int(user["id"]))
    if role == "student":
        own = _student_for_user(user)
        return {own} if own else set()
    return set()


def _assert_student_access(student_id: str, user: dict):
    visible = _visible_student_ids(user)
    if visible is not None and student_id not in visible:
        raise PredictionError(
            "STUDENT_SCOPE_FORBIDDEN",
            "You are not authorized to view or predict risk for this student.",
            403,
        )
    with session_scope() as session:
        if not session.scalar(select(Student.id).where(Student.student_id == student_id)):
            raise PredictionError("STUDENT_NOT_FOUND", "Student not found.", 404)


def _active_model():
    with session_scope() as session:
        model = session.scalar(
            select(ModelVersion)
            .where(ModelVersion.is_active.is_(True), ModelVersion.evidence_status == "verified")
            .order_by(ModelVersion.id.desc())
        )
        if not model:
            raise PredictionError(
                "ACTIVE_MODEL_NOT_AVAILABLE",
                "No active verified model is available. Activate a completed Phase 8 model first.",
                409,
            )
        record = {
            "id": model.id,
            "version": model.version_id,
            "target": model.target_column,
            "features": _json(model.features_json, []),
            "importance": _json(model.feature_importance_json, []),
            "artifact_checksum": model.artifact_checksum,
        }
    if record["features"] != training_service.FEATURES:
        raise PredictionError(
            "MODEL_SCHEMA_UNSUPPORTED",
            "The active model feature schema is not supported by this prediction service.",
            409,
        )
    try:
        pipeline = training_service.load_model_artifact(record["version"])
    except training_service.MLTrainingError as error:
        raise PredictionError(error.code, error.message, error.status, error.details) from error
    if not hasattr(pipeline, "predict_proba"):
        raise PredictionError(
            "MODEL_PROBABILITY_UNAVAILABLE",
            "The active model does not support probability predictions.",
            409,
        )
    return record, pipeline


def _nullable_number(value, field: str, *, minimum=None, maximum=None, integer=False):
    if value is None or (isinstance(value, str) and not value.strip()):
        return None
    if isinstance(value, bool):
        raise PredictionError("INVALID_FEATURE_VALUE", f"{field} must be numeric.", 422, {"field": field})
    try:
        number = float(value)
    except (TypeError, ValueError) as error:
        raise PredictionError("INVALID_FEATURE_VALUE", f"{field} must be numeric.", 422, {"field": field}) from error
    if not np.isfinite(number):
        raise PredictionError("INVALID_FEATURE_VALUE", f"{field} must be finite.", 422, {"field": field})
    if minimum is not None and number < minimum or maximum is not None and number > maximum:
        raise PredictionError(
            "FEATURE_OUT_OF_RANGE",
            f"{field} must be between {minimum if minimum is not None else '-infinity'} and {maximum if maximum is not None else 'infinity'}.",
            422,
            {"field": field, "minimum": minimum, "maximum": maximum},
        )
    if integer:
        if not number.is_integer():
            raise PredictionError("INVALID_FEATURE_VALUE", f"{field} must be a whole number.", 422, {"field": field})
        return int(number)
    return number


def _nullable_text(value, field: str, maximum=255):
    if value is None:
        return None
    text = str(value).strip()
    if not text:
        return None
    if len(text) > maximum:
        raise PredictionError("INVALID_FEATURE_VALUE", f"{field} is too long.", 422, {"field": field})
    return text


def _boolean_value(value):
    if value is None or value == "":
        return None
    if isinstance(value, bool):
        return value
    normalized = str(value).strip().lower()
    if normalized in {"yes", "true", "1", "supported"}:
        return True
    if normalized in {"no", "false", "0", "unsupported"}:
        return False
    raise PredictionError(
        "INVALID_FEATURE_VALUE",
        "financial_support must be yes/no or true/false.",
        422,
        {"field": "financial_support"},
    )


def validate_features(features):
    if not isinstance(features, dict):
        raise PredictionError("INVALID_SCHEMA", "features must be a JSON object.", 400)
    expected = set(training_service.FEATURES)
    received = set(features)
    missing = sorted(expected - received)
    unknown = sorted(received - expected)
    if missing or unknown:
        raise PredictionError(
            "INVALID_SCHEMA",
            "Prediction features must match the active model schema exactly.",
            422,
            {"missing_fields": missing, "unknown_fields": unknown, "expected_fields": training_service.FEATURES},
        )
    return {
        "age": _nullable_number(features["age"], "age", minimum=Config.MIN_STUDENT_AGE, maximum=Config.MAX_STUDENT_AGE, integer=True),
        "previous_score": _nullable_number(features["previous_score"], "previous_score", minimum=0, maximum=100),
        "current_score": _nullable_number(features["current_score"], "current_score", minimum=0, maximum=100),
        "failed_subjects": _nullable_number(features["failed_subjects"], "failed_subjects", minimum=0, integer=True),
        "assignment_completion_rate": _nullable_number(features["assignment_completion_rate"], "assignment_completion_rate", minimum=0, maximum=100),
        "attendance_percentage": _nullable_number(features["attendance_percentage"], "attendance_percentage", minimum=0, maximum=100),
        "lms_login_frequency": _nullable_number(features["lms_login_frequency"], "lms_login_frequency", minimum=0, integer=True),
        "average_session_duration": _nullable_number(features["average_session_duration"], "average_session_duration", minimum=0),
        "engagement_score": _nullable_number(features["engagement_score"], "engagement_score", minimum=0, maximum=100),
        "gender": _nullable_text(features["gender"], "gender", 32),
        "course": _nullable_text(features["course"], "course"),
        "semester": _nullable_text(features["semester"], "semester", 64),
        "financial_support": _boolean_value(features["financial_support"]),
    }


def risk_level(probability: float):
    if probability >= Config.PREDICTION_HIGH_RISK_THRESHOLD:
        return "High"
    if probability >= Config.PREDICTION_MEDIUM_RISK_THRESHOLD:
        return "Medium"
    return "Low"


def _explanation(model, features, probability):
    top = model["importance"][:3]
    names = [item.get("feature") for item in top if item.get("feature") in features]
    observed = [f"{name}={features[name]}" for name in names if features.get(name) is not None]
    message = (
        f"Model {model['version']} estimated a {probability:.1%} dropout probability. "
        + (f"Its strongest aggregate training features were {', '.join(names)}. " if names else "")
        + (f"Values supplied for those features were {', '.join(observed)}. " if observed else "")
        + "Feature importance is population-level model evidence and does not establish why an individual student received this result."
    )
    return {"summary": message, "top_global_features": top, "causal_claim": False}


def _score_rows(model, pipeline, rows):
    frame = pd.DataFrame(rows, columns=training_service.FEATURES)
    predicted = pipeline.predict(frame)
    probabilities = pipeline.predict_proba(frame)
    classes = [int(value) for value in pipeline.classes_]
    if 1 not in classes:
        raise PredictionError("MODEL_CLASS_UNAVAILABLE", "The active model has no at-risk probability class.", 409)
    positive_index = classes.index(1)
    results = []
    for index, features in enumerate(rows):
        dropout = float(probabilities[index][positive_index])
        predicted_class = int(predicted[index])
        results.append(
            {
                "predicted_class": predicted_class,
                "predicted_label": "at_risk" if predicted_class == 1 else "retained",
                "dropout_probability": dropout,
                "retention_probability": 1.0 - dropout,
                "risk_score": round(dropout * 100.0, 2),
                "risk_level": risk_level(dropout),
                "explanation": _explanation(model, features, dropout),
            }
        )
    return results


def _alert_recipients(student: Student, requester: dict):
    recipients = {(int(requester["id"]), requester["role"])}
    if student.user_id:
        recipients.add((int(student.user_id), "student"))
    recipients.update(_teacher_recipients(student.student_id))
    return sorted(recipients)


def _create_alerts(session, prediction: Prediction, student: Student, model, requester: dict, now):
    if prediction.dropout_probability < Config.PREDICTION_ALERT_THRESHOLD:
        return []
    created = []
    for recipient_id, recipient_role in _alert_recipients(student, requester):
        suppression_key = f"{student.student_id}:{model['id']}:{recipient_id}:high-risk"
        existing = session.scalar(
            select(RiskAlert).where(
                RiskAlert.suppression_key == suppression_key,
                RiskAlert.suppression_until > now,
            ).order_by(RiskAlert.id.desc())
        )
        if existing:
            continue
        alert = RiskAlert(
            alert_key=f"alert-{uuid.uuid4().hex[:20]}",
            suppression_key=suppression_key,
            prediction_id=prediction.id,
            student_id=student.student_id,
            severity=prediction.risk_level,
            reason=(
                f"Verified model {model['version']} recorded a {prediction.risk_score:.2f}% "
                "academic dropout-risk score. Review with appropriate human context."
            ),
            status="unread",
            assigned_to_user_id=recipient_id,
            recipient_role=recipient_role,
            recipient_user_id=recipient_id,
            created_at=now,
            suppression_until=now + timedelta(hours=Config.PREDICTION_ALERT_SUPPRESSION_HOURS),
            updated_at=now,
        )
        session.add(alert)
        session.flush()
        created.append(alert.id)
    return created


def _persist_predictions(student_rows, scores, model, requester, *, prediction_type, dataset_id=None, batch_key=None, input_source):
    now = _utcnow()
    payloads = []
    with session_scope() as session:
        for item, score in zip(student_rows, scores):
            student = session.scalar(select(Student).where(Student.student_id == item["student_id"]))
            if not student:
                raise PredictionError("STUDENT_NOT_FOUND", f"Student {item['student_id']} was not found.", 422)
            prediction = Prediction(
                prediction_key=f"pred-{uuid.uuid4().hex[:20]}",
                student_id=student.student_id,
                model_version_id=model["id"],
                dataset_id=dataset_id,
                requested_by_user_id=requester.get("id"),
                batch_key=batch_key,
                prediction_type=prediction_type,
                predicted_class=score["predicted_class"],
                predicted_label=score["predicted_label"],
                dropout_probability=score["dropout_probability"],
                retention_probability=score["retention_probability"],
                risk_score=score["risk_score"],
                risk_level=score["risk_level"],
                target_column=model["target"],
                input_source=input_source,
                disclaimer=DISCLAIMER,
                feature_snapshot_json=_dump(item["features"]),
                explanation_json=_dump(score["explanation"]),
                created_at=now,
            )
            session.add(prediction)
            session.flush()
            alert_ids = _create_alerts(session, prediction, student, model, requester, now)
            payloads.append(_serialize_prediction(prediction, student.name, model["version"], alert_ids))
        session.add(
            AuditTrail(
                user_email=requester["email"],
                action_type="Academic Risk Prediction",
                description=(
                    f"Created {len(payloads)} verified {prediction_type} prediction(s) "
                    f"with active model {model['version']}."
                ),
            )
        )
    return payloads


def predict_single(student_id: str, features, user: dict):
    student_id = str(student_id or "").strip()
    if not student_id:
        raise PredictionError("STUDENT_ID_REQUIRED", "student_id is required.", 400)
    _assert_student_access(student_id, user)
    clean = validate_features(features)
    model, pipeline = _active_model()
    score = _score_rows(model, pipeline, [clean])[0]
    return _persist_predictions(
        [{"student_id": student_id, "features": clean}],
        [score],
        model,
        user,
        prediction_type="single",
        input_source="validated_request",
    )[0]


def _dataset_rows(dataset_id: int):
    with session_scope() as session:
        dataset = session.get(Dataset, dataset_id)
        if not dataset:
            raise PredictionError("DATASET_NOT_FOUND", "Dataset not found.", 404)
        if dataset.status != "completed":
            raise PredictionError("DATASET_NOT_COMPLETED", "Only completed datasets can be predicted.", 409)
        job = session.scalar(
            select(IngestionJob).where(
                IngestionJob.dataset_id == dataset.id,
                IngestionJob.status == "completed",
            ).order_by(IngestionJob.completed_at.desc(), IngestionJob.id.desc())
        )
        if not job:
            raise PredictionError("VALIDATED_ROWS_NOT_FOUND", "No completed ingestion rows were found.", 422)
        staged = list(session.scalars(select(StagedIngestionRow).where(StagedIngestionRow.ingestion_job_id == job.id).order_by(StagedIngestionRow.row_number)))
        rows = [_json(row.normalized_data_json, {}) for row in staged]
        name = dataset.name
    if not rows:
        raise PredictionError("VALIDATED_ROWS_NOT_FOUND", "The dataset contains no validated rows.", 422)
    if len(rows) > Config.PREDICTION_BATCH_MAX_ROWS:
        raise PredictionError("BATCH_TOO_LARGE", "The dataset exceeds the configured prediction row limit.", 413)
    return name, rows


def predict_batch(dataset_id, user: dict):
    if user.get("role") != "super_admin" and user.get("role") not in ANALYST_ROLES:
        raise PredictionError("BATCH_PREDICTION_FORBIDDEN", "Batch prediction is restricted to administrators and analysts.", 403)
    try:
        dataset_id = int(dataset_id)
    except (TypeError, ValueError) as error:
        raise PredictionError("DATASET_ID_REQUIRED", "A numeric dataset_id is required.", 400) from error
    dataset_name, source_rows = _dataset_rows(dataset_id)
    clean_rows = []
    for index, row in enumerate(source_rows, start=1):
        student_id = str(row.get("student_id") or "").strip()
        if not student_id:
            raise PredictionError("INVALID_DATASET_SCHEMA", f"Validated row {index} has no student_id.", 422)
        missing = sorted(set(training_service.FEATURES) - set(row))
        if missing:
            raise PredictionError(
                "INVALID_DATASET_SCHEMA",
                f"Validated row {index} does not match the active model schema.",
                422,
                {"row_number": index, "student_id": student_id, "missing_fields": missing},
            )
        try:
            features = validate_features({feature: row.get(feature) for feature in training_service.FEATURES})
        except PredictionError as error:
            error.details = {**error.details, "row_number": index, "student_id": student_id}
            raise
        clean_rows.append({"student_id": student_id, "features": features})
    model, pipeline = _active_model()
    scores = _score_rows(model, pipeline, [row["features"] for row in clean_rows])
    batch_key = f"batch-{uuid.uuid4().hex[:20]}"
    predictions = _persist_predictions(
        clean_rows,
        scores,
        model,
        user,
        prediction_type="batch",
        dataset_id=dataset_id,
        batch_key=batch_key,
        input_source="validated_dataset",
    )
    distribution = {"Low": 0, "Medium": 0, "High": 0}
    for result in predictions:
        distribution[result["risk_level"]] += 1
    return {
        "batch_key": batch_key,
        "dataset_id": dataset_id,
        "dataset_name": dataset_name,
        "model_version": model["version"],
        "total": len(predictions),
        "risk_distribution": distribution,
        "predictions": predictions,
        "created_at": predictions[0]["created_at"] if predictions else _iso(_utcnow()),
        "disclaimer": DISCLAIMER,
    }


def _serialize_prediction(prediction, student_name, model_version, alert_ids=None):
    return {
        "id": prediction.id,
        "prediction_key": prediction.prediction_key,
        "batch_key": prediction.batch_key,
        "prediction_type": prediction.prediction_type,
        "student_id": prediction.student_id,
        "student_name": student_name,
        "dataset_id": prediction.dataset_id,
        "predicted_class": prediction.predicted_class,
        "predicted_label": prediction.predicted_label,
        "dropout_probability": prediction.dropout_probability,
        "retention_probability": prediction.retention_probability,
        "risk_score": prediction.risk_score,
        "risk_level": prediction.risk_level,
        "model_version": model_version,
        "target": prediction.target_column,
        "input_source": prediction.input_source,
        "features": _json(prediction.feature_snapshot_json, {}),
        "explanation": _json(prediction.explanation_json, {}),
        "disclaimer": prediction.disclaimer or DISCLAIMER,
        "alert_ids": alert_ids or [],
        "created_at": _iso(prediction.created_at),
    }


def list_predictions(user: dict, limit=None, risk=None):
    try:
        limit = min(Config.PREDICTION_HISTORY_LIMIT, max(1, int(limit or Config.PREDICTION_HISTORY_LIMIT)))
    except (TypeError, ValueError) as error:
        raise PredictionError("INVALID_LIMIT", "limit must be a positive integer.", 400) from error
    visible = _visible_student_ids(user)
    with session_scope() as session:
        query = select(Prediction).order_by(Prediction.created_at.desc(), Prediction.id.desc()).limit(limit)
        if visible is not None:
            if not visible:
                return []
            query = query.where(Prediction.student_id.in_(visible))
        if risk in {"Low", "Medium", "High"}:
            query = query.where(Prediction.risk_level == risk)
        records = list(session.scalars(query))
        result = []
        for prediction in records:
            student = session.scalar(select(Student).where(Student.student_id == prediction.student_id))
            model = session.get(ModelVersion, prediction.model_version_id)
            result.append(_serialize_prediction(prediction, student.name if student else "Not recorded", model.version_id if model else "Not recorded"))
        return result


def prediction_summary(user: dict):
    visible = _visible_student_ids(user)
    distribution = {"Low": 0, "Medium": 0, "High": 0}
    if visible is not None and not visible:
        high_rows = []
    else:
        with session_scope() as session:
            count_query = select(
                Prediction.risk_level, func.count(Prediction.id)
            ).group_by(Prediction.risk_level)
            high_query = (
                select(Prediction)
                .where(Prediction.risk_level == "High")
                .order_by(Prediction.created_at.desc(), Prediction.id.desc())
                .limit(Config.PREDICTION_HISTORY_LIMIT)
            )
            if visible is not None:
                count_query = count_query.where(Prediction.student_id.in_(visible))
                high_query = high_query.where(Prediction.student_id.in_(visible))
            for level, count in session.execute(count_query):
                if level in distribution:
                    distribution[level] = int(count)
            high_rows = []
            for prediction in session.scalars(high_query):
                student = session.scalar(
                    select(Student).where(Student.student_id == prediction.student_id)
                )
                model = session.get(ModelVersion, prediction.model_version_id)
                high_rows.append(
                    _serialize_prediction(
                        prediction,
                        student.name if student else "Not recorded",
                        model.version_id if model else "Not recorded",
                    )
                )
    return {
        "total": sum(distribution.values()),
        "risk_distribution": distribution,
        "high_risk": high_rows,
        "thresholds": {
            "medium": Config.PREDICTION_MEDIUM_RISK_THRESHOLD,
            "high": Config.PREDICTION_HIGH_RISK_THRESHOLD,
            "alert": Config.PREDICTION_ALERT_THRESHOLD,
            "alert_suppression_hours": Config.PREDICTION_ALERT_SUPPRESSION_HOURS,
        },
        "disclaimer": DISCLAIMER,
    }


def list_prediction_datasets(user: dict):
    if user.get("role") != "super_admin" and user.get("role") not in ANALYST_ROLES:
        raise PredictionError("BATCH_PREDICTION_FORBIDDEN", "Batch datasets are restricted to administrators and analysts.", 403)
    with session_scope() as session:
        datasets = list(session.scalars(select(Dataset).where(Dataset.status == "completed").order_by(Dataset.created_at.desc())))
    output = []
    for dataset in datasets:
        try:
            _name, rows = _dataset_rows(dataset.id)
            eligible = all(set(training_service.FEATURES).issubset(row) and row.get("student_id") for row in rows)
            reason = None if eligible else "One or more validated rows do not match the active feature schema."
        except PredictionError as error:
            eligible, reason = False, error.message
            rows = []
        output.append({"id": dataset.id, "name": dataset.name, "version": dataset.version, "row_count": len(rows), "eligible": eligible, "reason": reason})
    return output


def list_student_options(user: dict):
    visible = _visible_student_ids(user)
    with session_scope() as session:
        # Select only prediction-relevant columns. Avoid loading unrelated legacy
        # date fields while assembling an honest partial feature schema from the
        # persisted student profile when no ingestion row exists.
        query = select(
            Student.student_id,
            Student.name,
            Student.age,
            Student.gender,
            Student.semester,
            Student.attendance,
            Student.lms_logins,
        ).order_by(Student.student_id)
        if visible is not None:
            if not visible:
                return []
            query = query.where(Student.student_id.in_(visible))
        students = list(session.execute(query))
        staged = list(session.scalars(select(StagedIngestionRow).order_by(StagedIngestionRow.id.desc())))
    latest = {}
    for row in staged:
        if row.student_id not in latest:
            data = _json(row.normalized_data_json, {})
            if set(training_service.FEATURES).issubset(data):
                latest[row.student_id] = {key: data.get(key) for key in training_service.FEATURES}
    output = []
    for student in students:
        staged_features = latest.get(student.student_id)
        features = {key: None for key in training_service.FEATURES}
        if staged_features:
            features.update({key: staged_features.get(key) for key in features})
            feature_source = "validated_ingestion"
        else:
            profile_values = {
                "age": student.age,
                "gender": student.gender,
                "semester": student.semester,
                "attendance_percentage": student.attendance,
                "lms_login_frequency": student.lms_logins,
            }
            features.update(profile_values)
            feature_source = "persisted_student_profile"
        observed_fields = [key for key, value in features.items() if value is not None]
        output.append(
            {
                "student_id": student.student_id,
                "name": student.name,
                "features": features if observed_fields else None,
                "prediction_ready": bool(observed_fields),
                "feature_source": feature_source if observed_fields else None,
                "observed_fields": observed_fields,
                "missing_fields": [key for key in training_service.FEATURES if key not in observed_fields],
            }
        )
    return output


def _serialize_alert(alert, student_name=None, model_version=None):
    return {
        "id": alert.id,
        "alert_key": alert.alert_key,
        "prediction_id": alert.prediction_id,
        "student_id": alert.student_id,
        "student_name": student_name,
        "risk_level": alert.severity,
        "reason": alert.reason,
        "recipient_role": alert.recipient_role,
        "recipient_user_id": alert.recipient_user_id,
        "status": alert.status,
        "unread": alert.read_at is None,
        "created_at": _iso(alert.created_at),
        "read_at": _iso(alert.read_at),
        "resolved_at": _iso(alert.resolved_at),
        "resolution_note": alert.resolution_note,
        "model_version": model_version,
    }


def list_alerts(user: dict):
    role = user.get("role")
    visible = _visible_student_ids(user)
    with session_scope() as session:
        query = select(RiskAlert).order_by(RiskAlert.created_at.desc(), RiskAlert.id.desc())
        if role != "super_admin" and role not in ANALYST_ROLES:
            if role == "faculty_teacher":
                if not visible:
                    return []
                query = query.where(or_(RiskAlert.recipient_user_id == user.get("id"), RiskAlert.student_id.in_(visible)))
            else:
                query = query.where(RiskAlert.recipient_user_id == user.get("id"))
        alerts = list(session.scalars(query.limit(Config.PREDICTION_HISTORY_LIMIT)))
        result = []
        for alert in alerts:
            student = session.scalar(select(Student).where(Student.student_id == alert.student_id))
            prediction = session.get(Prediction, alert.prediction_id) if alert.prediction_id else None
            model = session.get(ModelVersion, prediction.model_version_id) if prediction else None
            result.append(_serialize_alert(alert, student.name if student else None, model.version_id if model else None))
        return result


def _authorized_alert(session, alert_id: int, user: dict):
    alert = session.get(RiskAlert, alert_id)
    if not alert:
        raise PredictionError("ALERT_NOT_FOUND", "Alert not found.", 404)
    role = user.get("role")
    if role == "super_admin" or role in ANALYST_ROLES or alert.recipient_user_id == user.get("id"):
        return alert
    if role == "faculty_teacher" and alert.student_id in _teacher_student_ids(int(user["id"])):
        return alert
    raise PredictionError("ALERT_FORBIDDEN", "You cannot access this alert.", 403)


def mark_alert_read(alert_id: int, user: dict):
    now = _utcnow()
    with session_scope() as session:
        alert = _authorized_alert(session, alert_id, user)
        if alert.read_at is None:
            alert.read_at = now
        if alert.status == "unread":
            alert.status = "read"
        alert.updated_at = now
        return _serialize_alert(alert)


def resolve_alert(alert_id: int, note: str, user: dict):
    if user.get("role") not in STAFF_ROLES:
        raise PredictionError("ALERT_RESOLUTION_FORBIDDEN", "Students cannot resolve academic-risk alerts.", 403)
    note = str(note or "").strip()
    if len(note) < 3 or len(note) > 2000:
        raise PredictionError("RESOLUTION_NOTE_REQUIRED", "A resolution note between 3 and 2000 characters is required.", 422)
    now = _utcnow()
    with session_scope() as session:
        alert = _authorized_alert(session, alert_id, user)
        alert.status = "resolved"
        alert.read_at = alert.read_at or now
        alert.resolved_at = now
        alert.resolution_note = note
        alert.updated_at = now
        session.add(AuditTrail(user_email=user["email"], action_type="Academic Risk Alert Resolved", description=f"Resolved alert {alert.alert_key} with a recorded note."))
        return _serialize_alert(alert)


def predictions_csv(user: dict):
    rows = list_predictions(user, limit=Config.PREDICTION_HISTORY_LIMIT)
    output = io.StringIO(newline="")
    fields = ["prediction_key", "batch_key", "student_id", "student_name", "predicted_class", "predicted_label", "dropout_probability", "retention_probability", "risk_score", "risk_level", "model_version", "created_at", "disclaimer"]
    writer = csv.DictWriter(output, fieldnames=fields, extrasaction="ignore")
    writer.writeheader()
    for row in rows:
        safe = {}
        for key in fields:
            value = row.get(key)
            if isinstance(value, str) and value.startswith(("=", "+", "-", "@")):
                value = "'" + value
            safe[key] = value
        writer.writerow(safe)
    return output.getvalue().encode("utf-8-sig")
