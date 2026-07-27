# Storage Architecture

## Scope and truth model

Phase 6 adds external artifact storage only. It does not implement MapReduce,
Spark, Kafka, model retraining, or distributed processing. The application has
four honest runtime states:

| API status | Meaning |
| --- | --- |
| `connected` | The configured WebHDFS endpoint answered a genuine request |
| `unavailable` | HDFS was selected but its WebHDFS request failed |
| `disabled` | Both HDFS and Local Demo Storage are disabled |
| `local_demo` | A restricted local development directory is selected |

Local Demo Storage is never HDFS. It provides no replication, distribution,
fault tolerance, DataNodes, blocks, capacity telemetry, or production guarantee.
When `HDFS_ENABLED=true`, HDFS is selected; `HDFS_LOCAL_DEMO_ENABLED=true` does
not silently convert an HDFS connection failure into local success.

## Components

- `storage/core.py`: configuration contract, logical path policy, common
  interface, disabled and unavailable adapters.
- `storage/hdfs_adapter.py`: genuine `hdfs.InsecureClient`/WebHDFS operations.
- `storage/local_demo.py`: same logical interface mapped beneath one restricted
  local root.
- `storage/factory.py`: adapter selection, cached health state, startup
  initialization.
- `storage/artifacts.py`: Phase 5 original, normalized, rejected and metadata
  artifact coordinator.
- `routes.py`: JWT/RBAC-protected API only; it does not construct raw clients.

Supported logical methods are health check, project-directory initialization,
list, mkdir, file/byte upload, download, byte/text read/write, status, existence,
move, delete, SHA-256 calculation and checksum verification.

## Logical paths and security

All client-visible paths are POSIX paths below `HDFS_BASE_PATH`, normally:

```text
/edupredict/
  raw/ validated/ processed/ predictions/ models/ reports/ logs/ rejected/
```

The policy rejects parent traversal, null bytes, backslashes, Windows drive and
UNC paths, absolute paths outside the base, unsafe filenames, root deletion and
root movement. The local adapter resolves every path and proves that it remains
beneath its configured root. Physical local paths and HDFS credentials are not
returned by the APIs.

## Dataset artifacts

Validation remains a database operation even if storage fails. When storage is
ready, each dataset writes:

- `raw/<dataset-id>/<safe-name>`: exact original CSV bytes;
- `validated/<dataset-id>/validated.csv`: canonical valid rows;
- `rejected/<dataset-id>/rejected_rows.csv`: formula-protected rejected rows;
- `validated/<dataset-id>/metadata.json`: non-secret counts and provenance.

Uploads use a temporary destination followed by a rename/replace. Size and
SHA-256 are verified. A coordinator error cleans already-written files where
possible and records `unavailable` or `failed`; it never rolls back a completed
database ingestion. Original CSV bytes are staged in
`dataset_artifact_payloads` so authorized retry is reliable. Older Phase 5
datasets may require the user to select the checksum-matching original CSV.

Dataset storage states are `pending`, `stored`, `local_demo`, `unavailable`,
`failed`, and `disabled`. Integrity states are `verified`, `unverified`,
`mismatch`, and `unavailable`.

## Authorization

Administrators and analysts may read status, browse, download, upload, create
approved directories and retry accessible dataset artifacts. Analysts are
restricted to `raw`, `validated`, `rejected`, and `reports`. Only administrators
may move or delete arbitrary paths. Teachers and students have no storage
browser access. Database roles, not browser-supplied roles, are authoritative.

## Failure behavior

Health and operations translate backend exceptions into safe messages. A failed
HDFS request cannot produce a connected response or fake listing. The public
platform overview continues returning database/model facts and includes the
honest selected storage status. Health results are cached for the configured
short duration; `refresh=true` forces a new check.

## Phase 7 consumer

The MapReduce service consumes only a completed dataset's logical
`validated_storage_path`. Local Simulation reads and writes through the same
selected storage adapter. Genuine Hadoop Streaming is permitted only with a
connected HDFS adapter because Hadoop workers require HDFS input/output paths.
Output is isolated below `/edupredict/processed/mapreduce/<job-id>` and checksum
verified when read back. A MapReduce failure does not alter Phase 5 database
records or source artifacts.
