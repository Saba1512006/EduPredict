"""Hadoop Streaming mapper for student engagement and academic-risk metrics.

The module deliberately has no Flask, database, or frontend dependency. It can
be shipped directly with Hadoop Streaming and also powers Local MapReduce
Simulation through ``run_mapper_stream``.
"""

from __future__ import annotations

import csv
import io
import json
import math
import re
import sys
from typing import TextIO


REQUIRED_FIELDS = (
    "student_id",
    "attendance_percentage",
    "assignment_completion_rate",
    "lms_login_frequency",
    "average_session_duration",
    "engagement_score",
    "failed_subjects",
    "current_score",
)

PERCENTAGE_FIELDS = {
    "attendance_percentage",
    "assignment_completion_rate",
    "engagement_score",
    "current_score",
}

NON_NEGATIVE_FIELDS = {
    "lms_login_frequency",
    "average_session_duration",
    "failed_subjects",
}


class MapperValidationError(ValueError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def normalize_column(value: str) -> str:
    normalized = str(value or "").strip().lower()
    return re.sub(r"_+", "_", re.sub(r"[\s-]+", "_", normalized))


def _number(record: dict, field: str) -> float:
    raw = record.get(field)
    if raw is None or str(raw).strip() == "":
        raise MapperValidationError(
            "MISSING_REQUIRED_FIELD", f"Required field '{field}' is missing."
        )
    try:
        value = float(raw)
    except (TypeError, ValueError) as exc:
        raise MapperValidationError(
            "INVALID_NUMERIC", f"Field '{field}' must be numeric."
        ) from exc
    if not math.isfinite(value):
        raise MapperValidationError(
            "INVALID_NUMERIC", f"Field '{field}' must be finite."
        )
    if field in PERCENTAGE_FIELDS and not 0 <= value <= 100:
        raise MapperValidationError(
            "OUT_OF_RANGE", f"Field '{field}' must be between 0 and 100."
        )
    if field in NON_NEGATIVE_FIELDS and value < 0:
        raise MapperValidationError(
            "OUT_OF_RANGE", f"Field '{field}' must be zero or positive."
        )
    if field == "failed_subjects" and not value.is_integer():
        raise MapperValidationError(
            "INVALID_NUMERIC", "Field 'failed_subjects' must be a whole number."
        )
    return value


def map_record(record: dict) -> tuple[str, dict[str, float]]:
    normalized = {normalize_column(key): value for key, value in record.items()}
    student_id = str(normalized.get("student_id") or "").strip()
    if not student_id:
        raise MapperValidationError(
            "MISSING_STUDENT_ID", "Required field 'student_id' is missing."
        )
    if len(student_id) > 64 or any(ord(char) < 32 for char in student_id):
        raise MapperValidationError(
            "INVALID_STUDENT_ID", "The student identifier is not valid."
        )

    metrics = {
        field: _number(normalized, field)
        for field in REQUIRED_FIELDS
        if field != "student_id"
    }
    return student_id, metrics


def _diagnostic(error_stream: TextIO, line_number: int, code: str, message: str):
    safe_message = " ".join(str(message).replace("\x00", "").split())[:300]
    error_stream.write(
        f"MALFORMED_RECORD line={line_number} code={code} message={safe_message}\n"
    )


def run_mapper_stream(
    input_stream: TextIO, output_stream: TextIO, error_stream: TextIO
) -> dict[str, int]:
    csv_header: list[str] | None = None
    emitted = 0
    rejected = 0

    for line_number, raw_line in enumerate(input_stream, start=1):
        line = raw_line.strip("\r\n")
        if not line.strip():
            continue
        try:
            if line.lstrip().startswith("{"):
                record = json.loads(line)
                if not isinstance(record, dict):
                    raise MapperValidationError(
                        "INVALID_JSON_RECORD", "JSON input must be an object."
                    )
            else:
                try:
                    values = next(csv.reader(io.StringIO(line.lstrip("\ufeff"))))
                except (csv.Error, StopIteration) as exc:
                    raise MapperValidationError(
                        "MALFORMED_CSV", "The CSV record could not be parsed."
                    ) from exc
                normalized_values = [normalize_column(value) for value in values]
                if csv_header is None and "student_id" in normalized_values:
                    csv_header = normalized_values
                    missing = [field for field in REQUIRED_FIELDS if field not in csv_header]
                    if missing:
                        raise MapperValidationError(
                            "MISSING_REQUIRED_COLUMNS",
                            "Missing required columns: " + ", ".join(missing),
                        )
                    continue
                if csv_header is None:
                    raise MapperValidationError(
                        "CSV_HEADER_REQUIRED",
                        "CSV input must begin with a header row.",
                    )
                if len(values) != len(csv_header):
                    raise MapperValidationError(
                        "CSV_COLUMN_COUNT_MISMATCH",
                        "The CSV record does not match the header column count.",
                    )
                record = dict(zip(csv_header, values))

            student_id, metrics = map_record(record)
            payload = json.dumps(metrics, sort_keys=True, separators=(",", ":"))
            output_stream.write(f"{student_id}\t{payload}\n")
            emitted += 1
        except json.JSONDecodeError:
            rejected += 1
            _diagnostic(
                error_stream, line_number, "MALFORMED_JSON", "The JSON record is invalid."
            )
        except MapperValidationError as exc:
            rejected += 1
            _diagnostic(error_stream, line_number, exc.code, str(exc))
        except Exception:
            rejected += 1
            _diagnostic(
                error_stream,
                line_number,
                "UNEXPECTED_RECORD_ERROR",
                "The record could not be processed.",
            )

    return {"emitted": emitted, "rejected": rejected}


def main() -> int:
    run_mapper_stream(sys.stdin, sys.stdout, sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

