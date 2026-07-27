# Genuine Hadoop HDFS and WebHDFS Setup

This guide is manual by design. EduPredict does not download Hadoop, edit system
environment variables, format a NameNode, start services, or modify Hadoop
configuration.

## What HDFS and WebHDFS are

HDFS is Hadoop's distributed filesystem. A NameNode owns filesystem metadata;
DataNodes store blocks. WebHDFS is the HTTP API through which EduPredict's
Python `hdfs` client performs real status, directory, write, read, rename and
delete operations. The common NameNode web address is
`http://localhost:9870`, but this URL alone does not prove a healthy DataNode or
a writable filesystem.

## Java and Hadoop prerequisites

1. Install a Hadoop-compatible JDK and verify `java -version`.
2. Set `JAVA_HOME` to the JDK directory, not its `bin` directory.
3. Install an appropriate Hadoop distribution and set `HADOOP_HOME` to its root.
4. On Windows, add `%JAVA_HOME%\bin`, `%HADOOP_HOME%\bin`, and
   `%HADOOP_HOME%\sbin` to `PATH` manually after review. Open a new terminal.
5. Windows Hadoop deployments may require compatible native helper binaries.
   Version mismatch, paths containing spaces, file permissions and unsupported
   Java/Hadoop combinations are common failures. A small Linux VM or WSL may be
   easier, but its networking must still expose WebHDFS to Flask.

Hadoop configuration normally involves:

- `etc/hadoop/core-site.xml`: `fs.defaultFS`, commonly `hdfs://localhost:9000`;
- `etc/hadoop/hdfs-site.xml`: storage directories, replication and
  `dfs.webhdfs.enabled=true`;
- `etc/hadoop/hadoop-env.cmd` or `hadoop-env.sh`: Java path;
- `etc/hadoop/workers`: DataNode hosts for multi-node deployments.

Use directories owned by the Hadoop service account. Do not point Hadoop data
directories at the EduPredict source tree.

## Critical NameNode formatting warning

`hdfs namenode -format` initializes a new namespace. Re-running it can discard
or reinitialize NameNode metadata so existing DataNode blocks are no longer
addressable. Never format an existing NameNode merely to fix a connection
problem. Back up metadata and confirm that a brand-new filesystem is intended.
EduPredict never executes this command.

## Start and verify a local cluster

After reviewing configuration and formatting a genuinely new NameNode exactly
once, start services using commands supported by the distribution. Typical
commands are:

```powershell
hdfs --daemon start namenode
hdfs --daemon start datanode
jps
```

Some Windows packages use `start-dfs.cmd`; Linux often uses `start-dfs.sh`.
Confirm the NameNode and at least one DataNode in logs and with:

```powershell
hdfs dfsadmin -report
hdfs dfs -ls /
```

Open `http://localhost:9870` and verify the actual NameNode UI. Then test
WebHDFS itself, not only its HTML page:

```powershell
curl.exe "http://localhost:9870/webhdfs/v1/?op=GETFILESTATUS"
```

Create the EduPredict namespace with the operating identity that runs Flask.
Use the narrowest permissions; do not make it world-writable:

```powershell
hdfs dfs -mkdir -p /edupredict
hdfs dfs -chown <hdfs-user>:<hdfs-group> /edupredict
hdfs dfs -chmod 750 /edupredict
hdfs dfs -mkdir -p /edupredict/raw /edupredict/validated /edupredict/processed /edupredict/predictions /edupredict/models /edupredict/reports /edupredict/logs /edupredict/rejected
hdfs dfs -put .\small-test.txt /edupredict/raw/
hdfs dfs -cat /edupredict/raw/small-test.txt
hdfs dfs -rm /edupredict/raw/small-test.txt
```

## EduPredict configuration

Set the backend environment before starting Flask:

```powershell
$env:HDFS_ENABLED = "true"
$env:HDFS_LOCAL_DEMO_ENABLED = "false"
$env:HDFS_URL = "http://localhost:9870"
$env:HDFS_USER = "<authorized-hdfs-user>"
$env:HDFS_BASE_PATH = "/edupredict"
$env:HDFS_TIMEOUT_SECONDS = "5"
python main.py
```

`HDFS_USER` may be empty only if cluster authentication and permissions permit
the process identity. `InsecureClient` is for WebHDFS without Kerberos. A
Kerberos-secured cluster requires an approved authenticated adapter not included
in Phase 6.

The opt-in destructive integration cycle creates a unique path only under
`/edupredict/validated/integration-tests`, then writes, reads, verifies, moves
and deletes its own files:

```powershell
$env:RUN_HDFS_INTEGRATION_TESTS = "true"
python -m unittest test_hdfs_integration.py -v
```

## Local Demo Storage without Hadoop

```powershell
$env:HDFS_ENABLED = "false"
$env:HDFS_LOCAL_DEMO_ENABLED = "true"
$env:HDFS_LOCAL_DEMO_PATH = ".\local_hdfs_demo"
python main.py
```

The UI says **Local Demo Storage**. It is a restricted local directory, not
HDFS or production storage.

## Troubleshooting and shutdown

- Connection refused/timeout: check the NameNode process, port, firewall,
  WebHDFS setting and NameNode logs.
- Permission denied: verify `HDFS_USER`, owner/group/mode and proxy-user rules.
  Do not solve it with unrestricted permissions.
- DataNode missing: inspect `dfs.datanode.data.dir`, disk access and logs; a
  NameNode web page alone is insufficient.
- `JAVA_HOME is incorrectly set`: use the JDK root and restart the terminal.
- Windows native I/O errors: verify native binaries match Hadoop and CPU
  architecture.

Stop cleanly with distribution-supported commands, for example:

```powershell
hdfs --daemon stop datanode
hdfs --daemon stop namenode
```

Linux uses the same daemon commands or `stop-dfs.sh`. Confirm shutdown with logs
and `jps`; do not kill processes or delete metadata directories for normal
shutdown.

## Enable genuine Hadoop Streaming for Phase 7

HDFS availability alone is insufficient. Locate the Streaming JAR shipped by
the same Hadoop installation (commonly below `%HADOOP_HOME%\share\hadoop\tools\lib`)
and review the path before setting:

```powershell
$env:HADOOP_MAPREDUCE_ENABLED = "true"
$env:HADOOP_EXECUTABLE = "$env:HADOOP_HOME\bin\hadoop.cmd"
$env:HADOOP_STREAMING_JAR = "$env:HADOOP_HOME\share\hadoop\tools\lib\hadoop-streaming-<version>.jar"
$env:HADOOP_STREAMING_PYTHON = "python3"
$env:HADOOP_MAPREDUCE_BASE_PATH = "/edupredict/processed/mapreduce"
```

Verify `hadoop version`, confirm the JAR exists, ensure worker nodes can execute
the configured Python token, and test write access below `/edupredict/processed`.
Then restart Flask so environment changes are loaded. See `MAPREDUCE.md` for the
opt-in end-to-end integration command. Do not claim a real Hadoop pass until a
Streaming job returns zero and its HDFS `part-*` output has been read back.
