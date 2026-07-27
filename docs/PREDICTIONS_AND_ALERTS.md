# Genuine Predictions and Academic-Risk Alerts

Phase 9 uses only the active, verified Phase 8 pipeline. Loading verifies the
registered SHA-256 before any inference. No fallback model, random score, or
locally calculated frontend result is used.

## Input contract

A single prediction requires an existing, authorized `student_id` and a
`features` object with exactly these canonical keys:

- numeric: `age`, `previous_score`, `current_score`, `failed_subjects`,
  `assignment_completion_rate`, `attendance_percentage`,
  `lms_login_frequency`, `average_session_duration`, `engagement_score`;
- categorical: `gender`, `course`, `semester`, `financial_support`.

Unknown or missing keys are rejected. Numeric bounds match ingestion rules.
Explicit null values are accepted because the fitted pipeline contains the
verified imputers. Batch prediction reads canonical rows from a completed
Phase 5 ingestion dataset and validates the same schema.

## Result and risk policy

Every persisted result records predicted class/label, dropout and retention
probabilities, normalized risk score (dropout probability multiplied by 100),
risk level, model version, target, timestamp, input source, feature snapshot,
and disclaimer.

Default configurable probability boundaries are:

- Low: below `PREDICTION_MEDIUM_RISK_THRESHOLD=0.35`;
- Medium: 0.35 up to `PREDICTION_HIGH_RISK_THRESHOLD=0.65`;
- High: 0.65 or above.

Alerts require `PREDICTION_ALERT_THRESHOLD` and are suppressed for the same
student/model/recipient during `PREDICTION_ALERT_SUPPRESSION_HOURS`. Alert
records preserve unread/read/resolved state, recipient, timestamps, and a
required human resolution note.

## Explanation limits

The explanation names the model version, probability, supplied values, and the
model's strongest aggregate training features. Feature importance is
population-level model evidence. The application never claims that a feature
caused an individual outcome. Predictions are decision support and require
human academic review.

## Authorization

- Administrator: all prediction history, batch/single prediction and alerts.
- Analyst: prediction analytics, batch prediction and authorized lifecycle work.
- Teacher: single prediction/history only for students in assigned classes.
- Student: only the linked personal student record, phrased as support evidence;
  students may read but cannot resolve alerts.

CSV history export follows the same role scope and protects spreadsheet cells
whose text begins with `=`, `+`, `-`, or `@`.

## Tests

```powershell
cd edupredict-backend
python -m unittest test_prediction.py -v
python -m unittest discover -p "test_*.py" -v
```
