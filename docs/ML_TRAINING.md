# Reproducible Machine-Learning Training

Phase 8 trains a genuine binary educational-risk baseline. Phase 9 consumes
only the activated, checksum-verified artifact for persisted predictions.

## Data and targets

Training reads canonical valid rows retained by a completed Phase 5 ingestion
job. Database-staged validated rows preserve the exact normalized contract even
when optional external storage is unavailable.

- `dropout_status`: retained/active = 0; dropped_out/dropout/dropped = 1.
- `retention_status`: retained/active = 0; not_retained/dropout = 1.

Every row needs a valid target. The dataset needs the configured minimum row
count and two classes suitable for a stratified split.

Numeric features are age, previous/current score, failed subjects, assignment
completion, attendance, LMS login frequency, session duration and engagement.
Categorical features are gender, course, semester and financial support.
Identifiers, names and email addresses are excluded.

## Pipeline and real evaluation

Numeric values use median imputation followed by `StandardScaler`, fitted only
on training rows/folds. Categorical values use most-frequent imputation and
one-hot encoding with unknown-category handling. The full preprocessor stays
inside the scikit-learn pipeline to prevent test-fold leakage.

Two genuine strategies are available:

- `baseline`: deterministic `RandomForestClassifier` with balanced class
  weights, fixed random state and `n_jobs=1`.
- `model_comparison`: stratified `GridSearchCV` compares
  `LogisticRegression`, `DecisionTreeClassifier` and
  `RandomForestClassifier`, selecting the best cross-validated macro F1 on the
  training partition only.

The untouched held-out partition produces accuracy, positive-class
precision/recall/F1, per-class retained/at-risk metrics, macro/micro/weighted
averages, a fixed-label confusion matrix, classification report and ROC-AUC
when valid. Tree importance or absolute logistic coefficients are aggregated
back to canonical source columns. These are split-specific facts, not
guarantees of future performance. A configurable recommended row count creates
an honest limited-evidence warning; it never manufactures extra rows.

## Lifecycle, artifacts and integrity

The API queues a background worker and returns HTTP 202 after the job record is
persisted. The UI polls every two seconds and displays `queued`, `running`, and
`completed` or `failed`, plus completed lifecycle steps: prepare data, fit,
evaluate, generate evidence, store artifacts and complete. The displayed ratio
is not an estimate of estimator internals. Heartbeats, start/end timestamps,
safe failure codes/details and strategy are stored in `training_jobs`. A
process lock and database active-job constraint prevent accidental concurrent
training. Cancellation is not claimed or fabricated.

Completed runs store:

- `/edupredict/models/training/<version>/pipeline.joblib`
- `/edupredict/models/training/<version>/preprocessor.joblib`
- `/edupredict/models/training/<version>/metadata.json`

Storage uses temporary writes and SHA-256 verification. Database model
registration occurs only after verification. Loading/activation re-check the
pipeline checksum. Joblib is executable serialization and must only be loaded
from this controlled, checksummed registry.

## Versions and scope

Verified versions begin at `v2.0.1`. Existing rows are preserved as
`legacy_unverified`; their historic numeric columns are not returned as verified
metrics and cannot be activated. Activation checksum-verifies the pipeline and
selects the artifact used by the Phase 9 prediction service. Versions that miss
the persisted at-risk precision/recall quality gate cannot be activated.

Administrators can see all authorized datasets, jobs and model versions.
Analysts can see only datasets, jobs, versions and downloadable artifacts they
own. Teacher and student accounts receive 403 from training APIs. The artifact
download endpoint verifies SHA-256 again and returns the checksum in
`X-Artifact-SHA256`.

```powershell
cd edupredict-backend
python manage.py db backup .\backups\before-phase8.db
python manage.py db upgrade
python -m unittest test_ml_training.py -v
python train_model.py --dataset-id 1 --target dropout_status --requested-by admin@edupredict.com --activate
```

## Limitations

- Comparison tuning is deliberately small and reproducible, not an exhaustive AutoML search.
- No calibration, fairness audit, SHAP or drift calculation.
- ROC-AUC is omitted when mathematically invalid.
- Small or synthetic datasets can produce unstable or optimistic metrics; the UI reports coverage honestly.
- Activation selects the artifact used by the Phase 9 prediction service.
