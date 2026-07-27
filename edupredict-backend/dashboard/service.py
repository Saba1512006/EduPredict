"""Real dashboard projections and persisted-event polling for Phase 10."""

from __future__ import annotations

import datetime as dt
import json
from collections import Counter

import database
from config import Config
from mapreduce import service as mapreduce_service
from storage import get_storage


class DashboardError(Exception):
    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def _json(value, fallback):
    if not value:
        return fallback
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return fallback


def _iso(value):
    if value is None:
        return None
    if isinstance(value, dt.datetime):
        parsed = value
    else:
        text = str(value).strip().replace("Z", "+00:00")
        try:
            parsed = dt.datetime.fromisoformat(text)
        except ValueError:
            return str(value)
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=dt.timezone.utc)
    return parsed.astimezone(dt.timezone.utc).isoformat().replace("+00:00", "Z")


def _now():
    return dt.datetime.now(dt.timezone.utc)


def _role(user):
    role = str(user.get("role") or "")
    return {"analyst_agent": "analyst", "faculty_teacher": "teacher"}.get(role, role)


def _safe_storage_health():
    try:
        health = get_storage().health_check()
        return {
            "status": health.get("status", "unavailable"),
            "selected_backend": health.get("selected_backend", "unavailable"),
            "display_name": health.get("display_name", "Storage Unavailable"),
            "base_logical_path": health.get("base_logical_path", Config.HDFS_BASE_PATH),
            "initialized": bool(health.get("initialized")),
            "project_directories_ready": bool(health.get("project_directories_ready")),
            "last_check_at": health.get("last_check_at"),
            "response_latency_ms": health.get("response_latency_ms"),
            "error": health.get("error"),
        }
    except Exception:
        return {
            "status": "unavailable",
            "selected_backend": "unavailable",
            "display_name": "Storage Unavailable",
            "base_logical_path": Config.HDFS_BASE_PATH,
            "initialized": False,
            "project_directories_ready": False,
            "last_check_at": None,
            "response_latency_ms": None,
            "error": "Storage health could not be verified.",
        }


def _safe_mapreduce_status():
    try:
        status = mapreduce_service.mapreduce_status()
        return {
            "effective_mode": status.get("effective_mode", "unavailable"),
            "display_name": status.get("display_name", "Unavailable"),
            "hadoop_available": bool(status.get("hadoop_available")),
            "local_simulation_enabled": bool(status.get("local_simulation_enabled")),
            "reason": status.get("hadoop_reason"),
        }
    except Exception:
        return {
            "effective_mode": "unavailable",
            "display_name": "Unavailable",
            "hadoop_available": False,
            "local_simulation_enabled": False,
            "reason": "MapReduce runtime status could not be verified.",
        }


def _group_counts(connection, table, column, where="", params=()):
    query = f"SELECT {column} AS label, COUNT(*) AS count FROM {table}"
    if where:
        query += f" WHERE {where}"
    query += f" GROUP BY {column}"
    counts = {}
    for row in connection.execute(query, params):
        label = str(row["label"] or "not_recorded").strip().lower().replace(" ", "_")
        counts[label] = counts.get(label, 0) + int(row["count"] or 0)
    return counts


def _active_model(connection):
    row = connection.execute(
        """
        SELECT version_id, model_name, algorithm, target_column, metrics_json,
               feature_importance_json, train_row_count, test_row_count,
               total_row_count, trained_at, artifact_checksum, evidence_status
        FROM model_versions
        WHERE is_active=1 AND evidence_status='verified'
        ORDER BY id DESC LIMIT 1
        """
    ).fetchone()
    if not row:
        return None
    return {
        "version": row["version_id"],
        "model_name": row["model_name"],
        "algorithm": row["algorithm"],
        "target": row["target_column"],
        "metrics": _json(row["metrics_json"], {}),
        "feature_importance": _json(row["feature_importance_json"], []),
        "train_rows": row["train_row_count"],
        "test_rows": row["test_row_count"],
        "total_rows": row["total_row_count"],
        "trained_at": _iso(row["trained_at"]),
        "artifact_checksum": row["artifact_checksum"],
        "evidence_status": row["evidence_status"],
    }


def _prediction_distribution(connection, student_ids=None):
    params = []
    scope = ""
    if student_ids is not None:
        if not student_ids:
            return {"Low": 0, "Medium": 0, "High": 0}, []
        marks = ",".join("?" for _ in student_ids)
        scope = f"WHERE student_id IN ({marks})"
        params.extend(student_ids)
    rows = connection.execute(
        f"""
        WITH latest AS (
            SELECT p.*, ROW_NUMBER() OVER (
                PARTITION BY student_id ORDER BY created_at DESC, id DESC
            ) AS row_number
            FROM predictions p {scope}
        )
        SELECT l.*, s.name AS student_name, mv.version_id AS model_version
        FROM latest l
        JOIN students s ON s.student_id=l.student_id
        JOIN model_versions mv ON mv.id=l.model_version_id
        WHERE l.row_number=1
        ORDER BY l.created_at DESC, l.id DESC
        """,
        params,
    ).fetchall()
    counts = Counter(row["risk_level"] for row in rows)
    distribution = {label: counts.get(label, 0) for label in ("Low", "Medium", "High")}
    high = [
        {
            "prediction_key": row["prediction_key"],
            "student_id": row["student_id"],
            "student_name": row["student_name"],
            "risk_level": row["risk_level"],
            "risk_score": row["risk_score"],
            "dropout_probability": row["dropout_probability"],
            "model_version": row["model_version"],
            "created_at": _iso(row["created_at"]),
        }
        for row in rows if row["risk_level"] == "High"
    ]
    return distribution, high


def admin_dashboard(user):
    if _role(user) != "super_admin":
        raise DashboardError("FORBIDDEN", "Administrator dashboard access is required.", 403)
    connection = database.get_db_connection()
    try:
        counts = {
            "users": connection.execute("SELECT COUNT(*) FROM users WHERE is_active=1").fetchone()[0],
            "students": connection.execute("SELECT COUNT(*) FROM students").fetchone()[0],
            "datasets": connection.execute("SELECT COUNT(*) FROM datasets").fetchone()[0],
            "ingestion_jobs": connection.execute("SELECT COUNT(*) FROM ingestion_jobs").fetchone()[0],
            "mapreduce_jobs": connection.execute("SELECT COUNT(*) FROM hadoop_jobs").fetchone()[0],
            "training_jobs": connection.execute("SELECT COUNT(*) FROM training_jobs").fetchone()[0],
            "predictions": connection.execute("SELECT COUNT(*) FROM predictions").fetchone()[0],
            "alerts": connection.execute("SELECT COUNT(*) FROM risk_alerts").fetchone()[0],
            "unresolved_alerts": connection.execute("SELECT COUNT(*) FROM risk_alerts WHERE status!='resolved'").fetchone()[0],
        }
        datasets = [dict(row) for row in connection.execute(
            """SELECT d.id, d.name, d.version, d.source_type, d.original_filename,
                      d.file_size_bytes, d.status, d.total_rows, d.valid_rows,
                      d.invalid_rows, d.duplicate_rows, d.storage_backend,
                      d.storage_status, d.integrity_status, d.created_at,
                      u.email AS uploader_email
               FROM datasets d
               LEFT JOIN users u ON u.id=d.created_by_user_id
               ORDER BY d.created_at DESC, d.id DESC LIMIT 50"""
        )]
        ingestion = [dict(row) for row in connection.execute(
            """SELECT ij.id, ij.job_key, ij.dataset_id, d.name AS dataset_name,
                      ij.source_type, ij.original_filename, ij.status,
                      ij.rows_received, ij.rows_accepted, ij.rows_rejected,
                      ij.duplicate_rows, ij.existing_record_conflicts,
                      ij.created_at, ij.started_at, ij.validated_at, ij.completed_at,
                      COALESCE(ij.failure_reason, ij.error_message) AS error_message,
                      u.email AS requested_by
               FROM ingestion_jobs ij
               LEFT JOIN datasets d ON d.id=ij.dataset_id
               LEFT JOIN users u ON u.id=ij.requested_by_user_id
               ORDER BY ij.created_at DESC, ij.id DESC LIMIT 50"""
        )]
        jobs = [dict(row) for row in connection.execute(
            """SELECT hj.job_id, hj.name, hj.dataset_id, d.name AS dataset_name,
                      hj.status, hj.execution_mode, hj.input_record_count,
                      hj.output_record_count, hj.malformed_record_count,
                      hj.queued_at, hj.started_at, hj.completed_at, hj.duration,
                      hj.return_code, hj.verified_execution,
                      SUBSTR(COALESCE(hj.error_log, hj.stderr_log, ''), 1, 500) AS error_message
               FROM hadoop_jobs hj
               LEFT JOIN datasets d ON d.id=hj.dataset_id
               ORDER BY hj.queued_at DESC, hj.id DESC LIMIT 50"""
        )]
        training = [dict(row) for row in connection.execute(
            """SELECT tj.job_key, tj.status, tj.algorithm, tj.dataset_id,
                      d.name AS dataset_name, tj.model_version_id, tj.row_count,
                      tj.created_at, tj.started_at, tj.completed_at,
                      SUBSTR(COALESCE(tj.error_message, ''), 1, 500) AS error_message
               FROM training_jobs tj
               LEFT JOIN datasets d ON d.id=tj.dataset_id
               ORDER BY tj.created_at DESC, tj.id DESC LIMIT 50"""
        )]
        audits = [dict(row) for row in connection.execute(
            """SELECT id, timestamp, user_email, action_type, description
               FROM audit_trail ORDER BY timestamp DESC, id DESC LIMIT 50"""
        )]
        distribution, high = _prediction_distribution(connection)
        prediction_details = [dict(row) for row in connection.execute(
            """WITH latest AS (
                   SELECT p.*, ROW_NUMBER() OVER (
                       PARTITION BY p.student_id ORDER BY p.created_at DESC, p.id DESC
                   ) AS row_number
                   FROM predictions p
               )
               SELECT l.prediction_key, l.student_id, s.name AS student_name,
                      s.department AS course, l.risk_level, l.risk_score,
                      l.dropout_probability, l.retention_probability,
                      mv.version_id AS model_version, l.created_at
               FROM latest l
               JOIN students s ON s.student_id=l.student_id
               JOIN model_versions mv ON mv.id=l.model_version_id
               WHERE l.row_number=1
               ORDER BY l.created_at DESC, l.id DESC"""
        )]
        alerts = [dict(row) for row in connection.execute(
            """SELECT ra.id, ra.alert_key, ra.student_id, s.name AS student_name,
                      s.department AS course, ra.severity, ra.reason, ra.status,
                      ra.recipient_role, ra.created_at, ra.read_at, ra.resolved_at,
                      ra.resolution_note, p.risk_score,
                      mv.version_id AS model_version
               FROM risk_alerts ra
               JOIN students s ON s.student_id=ra.student_id
               LEFT JOIN predictions p ON p.id=ra.prediction_id
               LEFT JOIN model_versions mv ON mv.id=p.model_version_id
               ORDER BY ra.created_at DESC, ra.id DESC LIMIT 50"""
        )]
        for collection in (datasets, ingestion, jobs, training, audits, prediction_details, alerts):
            for row in collection:
                for key in tuple(row):
                    if key.endswith("_at") or key in {"timestamp", "queued_at"}:
                        row[key] = _iso(row[key])
        return {
            "role": "administrator",
            "generated_at": _iso(_now()),
            "counts": counts,
            "users_by_role": _group_counts(connection, "users", "role", "is_active=1"),
            "dataset_statuses": _group_counts(connection, "datasets", "status"),
            "ingestion_statuses": _group_counts(connection, "ingestion_jobs", "status"),
            "mapreduce_statuses": _group_counts(connection, "hadoop_jobs", "status"),
            "training_statuses": _group_counts(connection, "training_jobs", "status"),
            "alert_statuses": _group_counts(connection, "risk_alerts", "status"),
            "risk_distribution": distribution,
            "high_risk_students": high[:10],
            "prediction_details": prediction_details,
            "alerts": alerts,
            "active_model": _active_model(connection),
            "datasets": datasets,
            "ingestion_jobs": ingestion,
            "mapreduce_jobs": jobs,
            "training_jobs": training,
            "audit_activity": audits,
            "system_health": {
                "database": {"status": "connected", "display_name": "Application database"},
                "storage": _safe_storage_health(),
                "mapreduce": _safe_mapreduce_status(),
                "api": {"status": "available", "display_name": "Flask API"},
            },
        }
    finally:
        connection.close()


def _teacher_student_ids(connection, teacher_id):
    return [row[0] for row in connection.execute(
        """
        SELECT DISTINCT se.student_id
        FROM student_enrollments se
        JOIN teacher_class_assignments tca
          ON tca.course_code=se.course_code AND tca.semester_id=se.semester_id
        WHERE tca.teacher_id=?
        ORDER BY se.student_id
        """,
        (teacher_id,),
    )]


def teacher_dashboard(user):
    if _role(user) not in {"teacher", "super_admin"}:
        raise DashboardError("FORBIDDEN", "Teacher dashboard access is required.", 403)
    connection = database.get_db_connection()
    try:
        student_ids = _teacher_student_ids(connection, user["id"])
        distribution, high = _prediction_distribution(connection, student_ids)
        marks = ",".join("?" for _ in student_ids)
        students = []
        attendance = {"average_percentage": None, "recorded_sessions": 0, "present": 0, "absent": 0, "late": 0, "leave": 0}
        engagement = {"average_lms_logins": None, "average_study_hours": None}
        history = []
        interventions = []
        if student_ids:
            students = [dict(row) for row in connection.execute(
                f"""SELECT student_id, name, department, semester, attendance, gpa,
                           lms_logins, study_hours, status
                    FROM students WHERE student_id IN ({marks}) ORDER BY name""",
                student_ids,
            )]
            metrics = connection.execute(
                f"""SELECT AVG(attendance), AVG(lms_logins), AVG(study_hours)
                    FROM students WHERE student_id IN ({marks})""", student_ids
            ).fetchone()
            attendance["average_percentage"] = round(metrics[0], 2) if metrics[0] is not None else None
            engagement["average_lms_logins"] = round(metrics[1], 2) if metrics[1] is not None else None
            engagement["average_study_hours"] = round(metrics[2], 2) if metrics[2] is not None else None
            statuses = connection.execute(
                f"""SELECT ar.status, COUNT(*) AS count
                    FROM attendance_records ar
                    JOIN attendance_sessions ats ON ats.id=ar.session_id
                    WHERE ats.teacher_id=? AND ar.student_id IN ({marks})
                    GROUP BY ar.status""",
                [user["id"], *student_ids],
            ).fetchall()
            for row in statuses:
                attendance[str(row["status"]).lower()] = row["count"]
                attendance["recorded_sessions"] += row["count"]
            history = [dict(row) for row in connection.execute(
                f"""SELECT p.prediction_key, p.student_id, s.name AS student_name,
                           p.risk_level, p.risk_score, p.dropout_probability,
                           mv.version_id AS model_version, p.created_at
                    FROM predictions p JOIN students s ON s.student_id=p.student_id
                    JOIN model_versions mv ON mv.id=p.model_version_id
                    WHERE p.student_id IN ({marks})
                    ORDER BY p.created_at DESC, p.id DESC LIMIT 20""", student_ids
            )]
            interventions = [dict(row) for row in connection.execute(
                f"""SELECT id, student_id, course_code, action_type, notes, outcome,
                           logged_at, followup_date
                    FROM teacher_interventions
                    WHERE teacher_id=? AND student_id IN ({marks})
                    ORDER BY logged_at DESC, id DESC LIMIT 20""",
                [user["id"], *student_ids],
            )]
        classes = [dict(row) for row in connection.execute(
            """SELECT tca.course_code, c.course_name, tca.semester_id, tca.section,
                      tca.room, COUNT(DISTINCT se.student_id) AS enrolled_count
               FROM teacher_class_assignments tca
               JOIN courses c ON c.course_code=tca.course_code
               LEFT JOIN student_enrollments se ON se.course_code=tca.course_code
                    AND se.semester_id=tca.semester_id
               WHERE tca.teacher_id=?
               GROUP BY tca.id ORDER BY tca.semester_id DESC, tca.course_code""",
            (user["id"],),
        )]
        alerts = [dict(row) for row in connection.execute(
            """SELECT ra.id, ra.alert_key, ra.student_id, s.name AS student_name,
                      ra.severity, ra.reason, ra.status, ra.created_at, ra.read_at,
                      ra.resolved_at, ra.resolution_note
               FROM risk_alerts ra JOIN students s ON s.student_id=ra.student_id
               WHERE ra.recipient_user_id=? ORDER BY ra.created_at DESC, ra.id DESC LIMIT 20""",
            (user["id"],),
        )]
        for collection in (history, interventions, alerts):
            for row in collection:
                for key in tuple(row):
                    if key.endswith("_at") or key in {"logged_at", "followup_date"}:
                        row[key] = _iso(row[key])
        return {
            "role": "teacher",
            "generated_at": _iso(_now()),
            "counts": {"classes": len(classes), "authorized_students": len(student_ids), "high_risk_students": len(high), "unresolved_alerts": sum(a["status"] != "resolved" for a in alerts)},
            "classes": classes,
            "students": students,
            "attendance": attendance,
            "engagement": engagement,
            "risk_distribution": distribution,
            "high_risk_students": high,
            "alerts": alerts,
            "student_history": history,
            "interventions": interventions,
        }
    finally:
        connection.close()


def _student_profile(connection, user):
    return connection.execute(
        """SELECT * FROM students WHERE user_id=? OR lower(email)=lower(?)
           ORDER BY CASE WHEN user_id=? THEN 0 ELSE 1 END LIMIT 1""",
        (user["id"], user["email"], user["id"]),
    ).fetchone()


def _student_recommendations(profile, latest_prediction):
    recommendations = []
    attendance = profile["attendance"]
    gpa = profile["gpa"]
    if attendance is None:
        recommendations.append("Attendance has not been recorded yet; check with your instructor if you expect a record.")
    elif attendance < 75:
        recommendations.append("Your recorded attendance is below 75%. Consider reviewing missed sessions with your instructor.")
    else:
        recommendations.append("Continue maintaining your recorded attendance and review any missed sessions promptly.")
    if gpa is None:
        recommendations.append("No GPA is recorded, so academic-performance guidance is not available yet.")
    elif gpa < 2.0:
        recommendations.append("Consider discussing tutoring or academic-support options with an advisor.")
    if latest_prediction:
        if latest_prediction["risk_level"] == "High":
            recommendations.append("The current model indicates higher support needs. Review this result with a teacher or advisor; it is not a final academic decision.")
        elif latest_prediction["risk_level"] == "Medium":
            recommendations.append("The current model suggests checking in on attendance, coursework, and available support with an advisor.")
        else:
            recommendations.append("The current model indicates lower risk, but continue using normal academic support when needed.")
    else:
        recommendations.append("No verified model prediction is available for your record.")
    return recommendations


def student_dashboard(user):
    if _role(user) not in {"student", "super_admin"}:
        raise DashboardError("FORBIDDEN", "Student dashboard access is required.", 403)
    connection = database.get_db_connection()
    try:
        profile = _student_profile(connection, user)
        if not profile:
            raise DashboardError("STUDENT_PROFILE_NOT_FOUND", "No student profile is linked to this account.", 404)
        student_id = profile["student_id"]
        predictions = [dict(row) for row in connection.execute(
            """SELECT p.prediction_key, p.predicted_label, p.dropout_probability,
                      p.retention_probability, p.risk_score, p.risk_level,
                      p.disclaimer, p.created_at, mv.version_id AS model_version
               FROM predictions p JOIN model_versions mv ON mv.id=p.model_version_id
               WHERE p.student_id=? ORDER BY p.created_at DESC, p.id DESC LIMIT 20""",
            (student_id,),
        )]
        latest_prediction = predictions[0] if predictions else None
        academics = [dict(row) for row in connection.execute(
            """SELECT course_code, term, credit_hours, marks, grade, grade_points, recorded_at
               FROM academic_records WHERE student_id=? ORDER BY recorded_at DESC, id DESC LIMIT 20""",
            (student_id,),
        )]
        enrollments = [dict(row) for row in connection.execute(
            """SELECT se.course_code, c.course_name, se.semester_id, se.grade,
                      se.grade_points, se.marks_obtained, se.status
               FROM student_enrollments se LEFT JOIN courses c ON c.course_code=se.course_code
               WHERE se.student_id=? ORDER BY se.semester_id DESC, se.course_code""",
            (student_id,),
        )]
        attendance_rows = [dict(row) for row in connection.execute(
            """SELECT ats.course_code, ats.session_date, ats.session_type, ar.status
               FROM attendance_records ar JOIN attendance_sessions ats ON ats.id=ar.session_id
               WHERE ar.student_id=? ORDER BY ats.session_date DESC, ar.id DESC LIMIT 30""",
            (student_id,),
        )]
        attendance_counts = Counter(row["status"] for row in attendance_rows)
        lms = connection.execute(
            """SELECT SUM(login_count) AS logins, SUM(click_count) AS clicks,
                      SUM(minutes_active) AS minutes, SUM(assignments_submitted) AS submissions,
                      MAX(activity_date) AS last_activity
               FROM lms_activity_records WHERE student_id=?""",
            (student_id,),
        ).fetchone()
        alerts = [dict(row) for row in connection.execute(
            """SELECT id, alert_key, severity, reason, status, created_at, read_at,
                      resolved_at, resolution_note
               FROM risk_alerts WHERE student_id=? AND (recipient_user_id=? OR recipient_role='student')
               ORDER BY created_at DESC, id DESC LIMIT 20""",
            (student_id, user["id"]),
        )]
        notifications = [dict(row) for row in connection.execute(
            """SELECT id, category, title, body, action_url, created_at, read_at
               FROM notifications WHERE user_id=? ORDER BY created_at DESC, id DESC LIMIT 20""",
            (user["id"],),
        )]
        for collection in (predictions, academics, alerts, notifications):
            for row in collection:
                for key in tuple(row):
                    if key.endswith("_at"):
                        row[key] = _iso(row[key])
        return {
            "role": "student",
            "generated_at": _iso(_now()),
            "profile": {key: profile[key] for key in ("student_id", "name", "department", "semester", "attendance", "gpa", "lms_logins", "study_hours", "status")},
            "academic_summary": {"gpa": profile["gpa"], "recorded_courses": len(academics), "enrollments": len(enrollments)},
            "academic_records": academics,
            "enrollments": enrollments,
            "attendance": {"recorded_percentage": profile["attendance"], "session_records": len(attendance_rows), "by_status": dict(attendance_counts), "history": attendance_rows},
            "engagement": {"profile_lms_logins": profile["lms_logins"], "profile_study_hours": profile["study_hours"], "activity_logins": lms["logins"], "clicks": lms["clicks"], "minutes_active": lms["minutes"], "assignments_submitted": lms["submissions"], "last_activity": _iso(lms["last_activity"])},
            "latest_prediction": latest_prediction,
            "prediction_history": predictions,
            "alerts": alerts,
            "notifications": notifications,
            "recommendations": _student_recommendations(profile, latest_prediction),
            "decision_support_disclaimer": "Model output supports discussion and does not determine your academic standing or future outcome.",
        }
    finally:
        connection.close()


def analyst_dashboard(user):
    if _role(user) not in {"analyst", "super_admin"}:
        raise DashboardError("FORBIDDEN", "Analyst dashboard access is required.", 403)
    connection = database.get_db_connection()
    try:
        totals = connection.execute(
            """SELECT COUNT(*) AS datasets, COALESCE(SUM(total_rows),0) AS total_rows,
                      COALESCE(SUM(valid_rows),0) AS valid_rows,
                      COALESCE(SUM(invalid_rows),0) AS invalid_rows,
                      COALESCE(SUM(duplicate_rows),0) AS duplicate_rows
               FROM datasets"""
        ).fetchone()
        quality_rate = round(totals["valid_rows"] * 100 / totals["total_rows"], 2) if totals["total_rows"] else None
        datasets = [dict(row) for row in connection.execute(
            """SELECT id, name, version, status, total_rows, valid_rows, invalid_rows,
                      duplicate_rows, existing_record_conflicts, storage_backend,
                      storage_status, integrity_status, created_at, completed_at
               FROM datasets ORDER BY created_at DESC, id DESC LIMIT 12"""
        )]
        ingestion = [dict(row) for row in connection.execute(
            """SELECT id, job_key, dataset_id, status, rows_received, rows_accepted,
                      rows_rejected, duplicate_rows, created_at, completed_at
               FROM ingestion_jobs ORDER BY created_at DESC, id DESC LIMIT 12"""
        )]
        jobs = [dict(row) for row in connection.execute(
            """SELECT job_id, status, execution_mode, backend_label, dataset_id,
                      input_record_count, output_record_count, malformed_record_count,
                      queued_at, completed_at
               FROM hadoop_jobs ORDER BY queued_at DESC, id DESC LIMIT 12"""
        )]
        training = [dict(row) for row in connection.execute(
            """SELECT job_key, status, algorithm, dataset_id, row_count, created_at,
                      completed_at, error_message
               FROM training_jobs ORDER BY created_at DESC, id DESC LIMIT 12"""
        )]
        distribution, high = _prediction_distribution(connection)
        for collection in (datasets, ingestion, jobs, training):
            for row in collection:
                for key in tuple(row):
                    if key.endswith("_at"):
                        row[key] = _iso(row[key])
        return {
            "role": "analyst",
            "generated_at": _iso(_now()),
            "dataset_quality": {"datasets": totals["datasets"], "total_rows": totals["total_rows"], "valid_rows": totals["valid_rows"], "invalid_rows": totals["invalid_rows"], "duplicate_rows": totals["duplicate_rows"], "valid_rate": quality_rate},
            "datasets": datasets,
            "ingestion_jobs": ingestion,
            "ingestion_statuses": _group_counts(connection, "ingestion_jobs", "status"),
            "storage": _safe_storage_health(),
            "mapreduce_runtime": _safe_mapreduce_status(),
            "mapreduce_jobs": jobs,
            "mapreduce_statuses": _group_counts(connection, "hadoop_jobs", "status"),
            "active_model": _active_model(connection),
            "training_jobs": training,
            "training_statuses": _group_counts(connection, "training_jobs", "status"),
            "predictions": {"total": connection.execute("SELECT COUNT(*) FROM predictions").fetchone()[0], "risk_distribution": distribution, "high_risk_students": high[:20]},
            "exports": [
                {"label": "Prediction history CSV", "path": "/api/predictions/export.csv"},
                {"label": "Rejected rows CSV", "path_template": "/api/ingestion-jobs/{job_id}/rejected-rows.csv"},
            ],
        }
    finally:
        connection.close()


def dashboard_for_role(user, requested_role):
    handlers = {
        "admin": admin_dashboard,
        "teacher": teacher_dashboard,
        "student": student_dashboard,
        "analyst": analyst_dashboard,
    }
    handler = handlers.get(requested_role)
    if not handler:
        raise DashboardError("UNKNOWN_DASHBOARD", "The requested dashboard does not exist.", 404)
    return handler(user)


def _parse_after(value):
    if not value:
        return _now() - dt.timedelta(seconds=Config.DASHBOARD_EVENT_INITIAL_LOOKBACK_SECONDS)
    try:
        parsed = dt.datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError as error:
        raise DashboardError("INVALID_EVENT_CURSOR", "The event cursor must be an ISO-8601 timestamp.", 400) from error
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=dt.timezone.utc)
    return parsed.astimezone(dt.timezone.utc)


def _event_time(value):
    if isinstance(value, dt.datetime):
        parsed = value
    else:
        try:
            parsed = dt.datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        except (TypeError, ValueError):
            return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=dt.timezone.utc)
    return parsed.astimezone(dt.timezone.utc)


def events_for_user(user, after=None, limit=None):
    """Return only persisted events; clients use overlapping cursors and ID de-duplication."""
    after_time = _parse_after(after)
    polled_at = _now()
    try:
        limit = int(limit or Config.DASHBOARD_EVENT_LIMIT)
    except (TypeError, ValueError) as error:
        raise DashboardError("INVALID_EVENT_LIMIT", "Event limit must be an integer.", 400) from error
    limit = min(Config.DASHBOARD_EVENT_LIMIT, max(1, limit))
    role = _role(user)
    connection = database.get_db_connection()
    events = []
    try:
        if role in {"super_admin", "analyst"}:
            for row in connection.execute(
                """SELECT id, job_key, original_filename, status, rows_accepted, rows_rejected,
                          COALESCE(completed_at, validated_at, updated_at, created_at) AS occurred_at
                   FROM ingestion_jobs WHERE status IN ('validated','completed','failed','validation_failed')
                   ORDER BY occurred_at DESC LIMIT 100"""
            ):
                filename = row["original_filename"] or row["job_key"]
                events.append({"id": f"ingestion:{row['id']}:{row['status']}", "type": f"ingestion_{row['status']}", "severity": "error" if "failed" in row["status"] else "success", "title": "Dataset ingestion update", "message": f"{filename} is {row['status']}: {row['rows_accepted']} accepted and {row['rows_rejected']} rejected.", "occurred_at": row["occurred_at"], "action_url": "/admin/datasets" if role == "super_admin" else "/analyst/datasets"})
            for row in connection.execute(
                """SELECT id, name, storage_status, COALESCE(stored_at, storage_attempted_at, updated_at, created_at) AS occurred_at
                   FROM datasets WHERE storage_status IN ('stored','local_demo','failed','unavailable','disabled')
                   ORDER BY occurred_at DESC LIMIT 100"""
            ):
                failed = row["storage_status"] in {"failed", "unavailable"}
                events.append({"id": f"storage:{row['id']}:{row['storage_status']}", "type": f"storage_{row['storage_status']}", "severity": "error" if failed else "info", "title": "Dataset storage update", "message": f"Storage for dataset {row['name']} is {row['storage_status']}.", "occurred_at": row["occurred_at"], "action_url": "/admin/storage" if role == "super_admin" else "/analyst/hdfs"})
            for row in connection.execute(
                """SELECT id, job_id, status, COALESCE(completed_at, updated_at, queued_at) AS occurred_at
                   FROM hadoop_jobs WHERE status IN ('completed','failed','cancelled')
                   ORDER BY occurred_at DESC LIMIT 100"""
            ):
                events.append({"id": f"mapreduce:{row['id']}:{row['status']}", "type": f"mapreduce_{row['status']}", "severity": "success" if row["status"] == "completed" else "error", "title": "MapReduce job update", "message": f"MapReduce job {row['job_id']} is {row['status']}.", "occurred_at": row["occurred_at"], "action_url": "/admin/mapreduce" if role == "super_admin" else "/analyst/mapreduce"})
            for row in connection.execute(
                """SELECT id, job_key, status, COALESCE(completed_at, updated_at, created_at) AS occurred_at
                   FROM training_jobs WHERE status IN ('completed','failed')
                   ORDER BY occurred_at DESC LIMIT 100"""
            ):
                events.append({"id": f"training:{row['id']}:{row['status']}", "type": f"training_{row['status']}", "severity": "success" if row["status"] == "completed" else "error", "title": "Model training update", "message": f"Training job {row['job_key']} is {row['status']}.", "occurred_at": row["occurred_at"], "action_url": "/admin/model" if role == "super_admin" else "/analyst/models"})
        if role in {"super_admin", "analyst", "teacher", "student"}:
            query = """SELECT ra.id, ra.alert_key, ra.student_id, ra.severity, ra.created_at, s.name
                       FROM risk_alerts ra JOIN students s ON s.student_id=ra.student_id"""
            params = []
            if role == "teacher":
                query += " WHERE ra.recipient_user_id=?"
                params.append(user["id"])
            elif role == "student":
                profile = _student_profile(connection, user)
                if not profile:
                    query += " WHERE 1=0"
                else:
                    query += " WHERE ra.student_id=? AND (ra.recipient_user_id=? OR ra.recipient_role='student')"
                    params.extend([profile["student_id"], user["id"]])
            query += " ORDER BY ra.created_at DESC, ra.id DESC LIMIT 100"
            for row in connection.execute(query, params):
                student_label = "your academic record" if role == "student" else f"{row['name']} ({row['student_id']})"
                events.append({"id": f"risk-alert:{row['id']}", "type": "new_high_risk_alert", "severity": "warning", "title": "Academic support alert", "message": f"A {str(row['severity']).lower()} support alert was recorded for {student_label}.", "occurred_at": row["created_at"], "action_url": "/student/insights" if role == "student" else ("/teacher/insights" if role == "teacher" else ("/admin/predictions" if role == "super_admin" else "/analyst/predictions"))})
        if role == "student":
            for row in connection.execute(
                """SELECT id, category, title, body, action_url, created_at
                   FROM notifications WHERE user_id=? ORDER BY created_at DESC, id DESC LIMIT 100""",
                (user["id"],),
            ):
                events.append({"id": f"notification:{row['id']}", "type": f"notification_{row['category']}", "severity": "info", "title": row["title"], "message": row["body"], "occurred_at": row["created_at"], "action_url": row["action_url"]})
    finally:
        connection.close()
    filtered = []
    for event in events:
        occurred = _event_time(event["occurred_at"])
        if occurred and after_time < occurred <= polled_at:
            event["occurred_at"] = _iso(occurred)
            filtered.append(event)
    filtered.sort(key=lambda item: (item["occurred_at"], item["id"]))
    filtered = filtered[-limit:]
    next_cursor = polled_at - dt.timedelta(seconds=Config.DASHBOARD_EVENT_CURSOR_OVERLAP_SECONDS)
    return {
        "strategy": "controlled_polling",
        "events": filtered,
        "polled_at": _iso(polled_at),
        "next_cursor": _iso(next_cursor),
        "next_poll_seconds": Config.DASHBOARD_POLL_SECONDS,
        "overlap_seconds": Config.DASHBOARD_EVENT_CURSOR_OVERLAP_SECONDS,
    }
