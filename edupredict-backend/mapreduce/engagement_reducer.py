"""Hadoop Streaming reducer for deterministic student engagement aggregates."""

from __future__ import annotations

import json
import sys
from collections.abc import Iterable
from typing import TextIO


METRIC_FIELDS = (
    "attendance_percentage",
    "assignment_completion_rate",
    "lms_login_frequency",
    "average_session_duration",
    "engagement_score",
    "failed_subjects",
    "current_score",
)


def _rounded(value: float) -> float:
    return round(float(value), 6)


def aggregate_student(student_id: str, rows: Iterable[dict]) -> dict:
    metrics = list(rows)
    if not metrics:
        raise ValueError("At least one metric record is required.")
    for record in metrics:
        missing = [field for field in METRIC_FIELDS if field not in record]
        if missing:
            raise ValueError("Intermediate record is missing required metrics.")

    count = len(metrics)
    sums = {
        field: sum(float(record[field]) for record in metrics)
        for field in METRIC_FIELDS
    }
    return {
        "student_id": student_id,
        "record_count": count,
        "average_attendance": _rounded(sums["attendance_percentage"] / count),
        "average_assignment_completion": _rounded(
            sums["assignment_completion_rate"] / count
        ),
        "lms_activity_total": _rounded(sums["lms_login_frequency"]),
        "average_lms_activity": _rounded(sums["lms_login_frequency"] / count),
        "average_session_duration": _rounded(
            sums["average_session_duration"] / count
        ),
        "average_engagement": _rounded(sums["engagement_score"] / count),
        "failed_subjects_total": int(sums["failed_subjects"]),
        "failed_subjects_max": int(
            max(float(record["failed_subjects"]) for record in metrics)
        ),
        "average_current_score": _rounded(sums["current_score"] / count),
    }


def _emit(output_stream: TextIO, student_id: str, rows: list[dict]):
    aggregate = aggregate_student(student_id, rows)
    output_stream.write(
        json.dumps(aggregate, sort_keys=True, separators=(",", ":")) + "\n"
    )


def run_reducer_stream(
    input_stream: TextIO, output_stream: TextIO, error_stream: TextIO
) -> dict[str, int]:
    current_student: str | None = None
    current_rows: list[dict] = []
    emitted = 0
    rejected = 0

    for line_number, raw_line in enumerate(input_stream, start=1):
        line = raw_line.strip()
        if not line:
            continue
        try:
            student_id, payload = line.split("\t", 1)
            metrics = json.loads(payload)
            if not student_id or not isinstance(metrics, dict):
                raise ValueError("Invalid intermediate record.")
            if current_student is not None and student_id != current_student:
                _emit(output_stream, current_student, current_rows)
                emitted += 1
                current_rows = []
            current_student = student_id
            current_rows.append(metrics)
        except Exception:
            rejected += 1
            error_stream.write(
                f"MALFORMED_INTERMEDIATE line={line_number} "
                "code=INVALID_INTERMEDIATE_RECORD\n"
            )

    if current_student is not None and current_rows:
        _emit(output_stream, current_student, current_rows)
        emitted += 1

    return {"emitted": emitted, "rejected": rejected}


def main() -> int:
    run_reducer_stream(sys.stdin, sys.stdout, sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

