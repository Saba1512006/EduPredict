# Phase 7: Hadoop Streaming MapReduce

Phase 7 adds one educational analytics job: `student_engagement_risk_aggregate`.
It uses the validated CSV artifact produced by Phase 5 and stored through the
Phase 6 storage abstraction. It does not train a model and does not use Spark
or Kafka.

## Honest execution modes

- **Hadoop Streaming** runs only when `HADOOP_MAPREDUCE_ENABLED=true`, the
  configured Hadoop executable and Streaming JAR exist, and the selected
  storage backend is genuine connected HDFS.
- **Local MapReduce Simulation** runs the same standalone mapper and reducer
  functions locally, including an explicit sort between map and reduce. It is
  not Hadoop, distributed execution, a cluster, or a production substitute.
- If the requested mode is unavailable, the API returns a safe error. An
  explicitly requested Hadoop job never silently becomes a local job.

The runtime status and every job response contain `execution_mode`,
`backend_label`, and `verified_execution`. Old simulated `hadoop_jobs` rows are
preserved as `legacy_unverified`; they are never presented as verified Hadoop
work.

## Input and mapper contract

The input is a UTF-8 Phase 5 canonical CSV (a JSON object per line is also
supported by the standalone mapper). Required fields are:

```text
student_id
attendance_percentage
assignment_completion_rate
lms_login_frequency
average_session_duration
engagement_score
failed_subjects
current_score
```

`engagement_mapper.py` validates identifiers, finite numeric values, 0–100
percentage/score ranges, non-negative LMS/session values, and whole
non-negative failed-subject counts. It emits:

```text
student_id<TAB>{compact deterministic JSON metrics}
```

Malformed rows are skipped and produce bounded diagnostics on stderr containing
only line number, code, and safe reason. The mapper has no Flask, database, or
frontend dependency.

## Reducer contract

`engagement_reducer.py` consumes mapper output sorted by `student_id` and emits
one compact, key-sorted JSON object per student. Each record contains:

- `record_count`;
- average attendance and assignment completion;
- LMS login total and average;
- average session duration and engagement;
- failed-subject total and maximum;
- average current score.

Floating-point outputs are deterministically rounded to six decimal places.
Malformed intermediate records are reported to stderr and do not fabricate an
aggregate.

## Job lifecycle and persistence

Migration `006 genuine_hadoop_streaming_mapreduce` additively extends the
existing `hadoop_jobs` table. A new job receives a unique `mr-...` identifier
and transitions according to actual work:

```text
queued -> running -> completed
                  -> failed
```

`cancelled` is reserved in the schema, but cancellation is not currently
supported because this implementation executes synchronously. Timestamps,
input/output logical paths, selected mode, return code, safe bounded logs,
counts, preview, retry lineage, and `verified_execution` are persisted. A
failed process or invalid output cannot be marked completed.

Outputs are written below:

```text
/edupredict/processed/mapreduce/<job-id>/part-00000.jsonl
```

Local simulation writes through the Phase 6 adapter using temporary-file
semantics and verifies SHA-256. Genuine Hadoop discovers and reads its returned
`part-*` output through genuine HDFS.

Retry creates a new job with a new identifier and points back to the original;
it never overwrites job evidence. Active jobs cannot be retried.

## Command security

The Hadoop command is an argument array and is executed with `shell=False`.
The job ID and logical paths pass the Phase 6 path policy; the remote Python
token uses a strict allowlist; mapper/reducer filenames are application-owned;
and user input is never interpolated into a shell command. Output uses a unique
job directory and Hadoop's normal refusal to overwrite an existing output path.

Example shape (paths vary by installation):

```text
hadoop jar <streaming-jar> \
  -D mapreduce.job.name=edupredict-<job-id> \
  -files <mapper>#engagement_mapper.py,<reducer>#engagement_reducer.py \
  -mapper "python3 engagement_mapper.py" \
  -reducer "python3 engagement_reducer.py" \
  -input /edupredict/validated/<dataset-id>/validated.csv \
  -output /edupredict/processed/mapreduce/<job-id>
```

## Configuration

```dotenv
HADOOP_MAPREDUCE_ENABLED=false
HADOOP_EXECUTABLE=hadoop
HADOOP_STREAMING_JAR=
HADOOP_STREAMING_PYTHON=python3
HADOOP_MAPREDUCE_BASE_PATH=/edupredict/processed/mapreduce
MAPREDUCE_LOCAL_SIMULATION_ENABLED=true
MAPREDUCE_TIMEOUT_SECONDS=300
MAPREDUCE_OUTPUT_PREVIEW_ROWS=20
MAPREDUCE_MAX_LOG_CHARS=12000
RUN_HADOOP_STREAMING_INTEGRATION_TESTS=false
```

For real execution, `HADOOP_STREAMING_JAR` must be the reviewed local path to
the installed `hadoop-streaming-*.jar`. Do not place secrets in these settings.

## API and authorization

Administrators and analysts may read status/history, select completed stored
datasets, create jobs, inspect output, and retry. Teachers and students receive
HTTP 403. Backend database roles are authoritative.

See `API.md` for routes. The old random `/api/hadoop/jobs` family returns HTTP
410 and cannot create simulated success records.

## Testing

Normal tests need no Hadoop:

```powershell
python -m unittest test_mapreduce.py -v
python -m unittest discover -p "test_*.py" -v
```

The optional genuine integration test is destructive only inside its own
unique directory below `/edupredict/processed/mapreduce/integration-tests`:

```powershell
$env:HDFS_ENABLED = "true"
$env:HDFS_LOCAL_DEMO_ENABLED = "false"
$env:HADOOP_MAPREDUCE_ENABLED = "true"
$env:HADOOP_STREAMING_JAR = "C:\reviewed\path\hadoop-streaming-x.y.z.jar"
$env:RUN_HADOOP_STREAMING_INTEGRATION_TESTS = "true"
python -m unittest test_hadoop_streaming_integration.py -v
```

Do not enable it unless a real Hadoop installation and genuine HDFS test path
are available. A skipped test or Local Simulation is not proof of Hadoop.

## Known limitations

- Execution is synchronous; cancellation and background worker recovery are
  not implemented.
- The primary job accepts canonical Phase 5 fields only; it does not guess
  aliases at MapReduce time.
- Local simulation is intended for deterministic classroom demonstrations and
  tests, not performance or distributed-processing claims.
- Real-Hadoop success must be reported only after an actual Streaming process
  returns zero and its HDFS output is read back successfully.
