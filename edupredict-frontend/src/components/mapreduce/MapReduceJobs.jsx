import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  IconAlertTriangle,
  IconCheck,
  IconDatabase,
  IconPlayerPlay,
  IconRefresh,
  IconRepeat,
  IconServerCog
} from '@tabler/icons-react'
import PageLayout from '../layout/PageLayout'
import PageHeader from '../layout/PageHeader'
import Button from '../ui/Button'
import EmptyState from '../ui/EmptyState'
import ErrorState from '../ui/ErrorState'
import Spinner from '../ui/Spinner'
import { useAuth } from '../../hooks/useAuth'
import mapReduceService from '../../services/mapReduceService'
import showToast from '../ui/Toast'
import './MapReduceJobs.css'

function friendly(value) {
  return String(value || 'Not recorded').replaceAll('_', ' ')
}

function dateValue(value) {
  return value ? new Date(value).toLocaleString() : 'Not recorded'
}

function modeLabel(mode) {
  if (mode === 'hadoop') return 'Hadoop Streaming'
  if (mode === 'local_simulation') return 'Local MapReduce Simulation'
  if (mode === 'legacy_unverified') return 'Legacy unverified record'
  if (mode === 'hdfs') return 'HDFS'
  return friendly(mode)
}

function StatusBadge({ value }) {
  return <span className={'mapreduce-badge is-' + (value || 'unknown')}>{friendly(value)}</span>
}

function JobProgress({ job }) {
  const progress = job?.monitoring?.progress_percent
  if (typeof progress !== 'number') {
    return <span className="mapreduce-progress-empty">{job?.status === 'legacy_unverified' ? 'No verified telemetry' : 'Not reported'}</span>
  }
  return (
    <div className="mapreduce-progress">
      <progress value={progress} max="100" aria-label={'Job progress ' + progress + '%'} />
      <span>{progress}%</span>
    </div>
  )
}

export function MapReduceJobs() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const portalRole = ['analyst', 'analyst_agent'].includes(user?.role) ? 'analyst' : 'admin'
  const datasetHistoryPath = portalRole === 'analyst' ? '/analyst/datasets' : '/admin/datasets'
  const [runtime, setRuntime] = useState(null)
  const [datasets, setDatasets] = useState([])
  const [jobs, setJobs] = useState([])
  const [selectedDataset, setSelectedDataset] = useState('')
  const [requestedMode, setRequestedMode] = useState('hadoop')
  const [selectedJob, setSelectedJob] = useState(null)
  const [output, setOutput] = useState(null)
  const [loading, setLoading] = useState(true)
  const [executing, setExecuting] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [error, setError] = useState(null)
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null)

  const eligibleDatasets = useMemo(
    () => datasets.filter(dataset => dataset.eligible),
    [datasets]
  )
  const activeJobs = useMemo(
    () => jobs.filter(job => ['queued', 'running'].includes(job.status)),
    [jobs]
  )
  const selectedDatasetRecord = useMemo(
    () => datasets.find(dataset => String(dataset.id) === String(selectedDataset)) || null,
    [datasets, selectedDataset]
  )

  const load = useCallback(async ({ silent = false, notify = false } = {}) => {
    if (!silent) setLoading(true)
    setError(null)
    try {
      const [statusResponse, jobsResponse] = await Promise.all([
        mapReduceService.status(),
        mapReduceService.listJobs()
      ])
      const nextRuntime = statusResponse.data?.status || null
      const nextDatasets = statusResponse.data?.datasets || []
      setRuntime(nextRuntime)
      setDatasets(nextDatasets)
      setJobs(jobsResponse.data?.jobs || [])
      setSelectedDataset(current => current || String(nextDatasets.find(item => item.eligible)?.id || ''))
      setLastUpdatedAt(new Date())
      if (notify) {
        if (nextRuntime?.hadoop_ready) {
          showToast.success('MapReduce status refreshed. Genuine Hadoop Streaming is ready.')
        } else {
          showToast.info('Status refreshed. ' + (nextRuntime?.hadoop_reason || 'Real Hadoop Streaming is unavailable.'))
        }
      }
      return true
    } catch (requestError) {
      const message = requestError.response?.data?.error?.message || 'MapReduce services are unavailable.'
      setError(message)
      if (notify) showToast.error('Refresh failed: ' + message)
      return false
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!executing && activeJobs.length === 0) return undefined
    const timer = window.setInterval(() => load({ silent: true }), 5000)
    return () => window.clearInterval(timer)
  }, [activeJobs.length, executing, load])

  const inspectJob = async (job) => {
    setSelectedJob(job)
    setOutput(null)
    try {
      const detail = await mapReduceService.getJob(job.job_id)
      setSelectedJob(detail.data)
      if (detail.data?.status === 'completed' && detail.data?.verified_execution) {
        const outputResponse = await mapReduceService.getOutput(job.job_id)
        setOutput(outputResponse.data)
      }
    } catch (requestError) {
      showToast.error(requestError.response?.data?.error?.message || 'The job could not be loaded.')
    }
  }

  const createJob = async () => {
    if (!selectedDataset) {
      showToast.error('Select a dataset with a validated storage artifact.')
      return
    }
    if (!runtime?.hadoop_ready) {
      showToast.error(runtime?.hadoop_reason || 'Genuine Hadoop Streaming is unavailable.')
      return
    }
    setExecuting(true)
    try {
      const response = await mapReduceService.createJob({
        datasetId: Number(selectedDataset),
        mode: requestedMode
      })
      setSelectedJob(response.data)
      setOutput(null)
      showToast[response.data.status === 'completed' ? 'success' : 'error'](
        'Job finished with status ' + friendly(response.data.status) + '.'
      )
      await load({ silent: true })
      if (response.data.status === 'completed') await inspectJob(response.data)
    } catch (requestError) {
      showToast.error(requestError.response?.data?.error?.message || 'The MapReduce job could not start.')
    } finally {
      setExecuting(false)
    }
  }

  const retryJob = async () => {
    if (!selectedJob) return
    if (!runtime?.hadoop_ready) {
      showToast.error(runtime?.hadoop_reason || 'Correct the Hadoop runtime before retrying.')
      return
    }
    setRetrying(true)
    try {
      const response = await mapReduceService.retryJob(selectedJob.job_id)
      setSelectedJob(response.data)
      setOutput(null)
      showToast[response.data.status === 'completed' ? 'success' : 'error'](
        'Retry finished with status ' + friendly(response.data.status) + '.'
      )
      await load({ silent: true })
      if (response.data.status === 'completed') await inspectJob(response.data)
    } catch (requestError) {
      showToast.error(requestError.response?.data?.error?.message || 'The job retry failed.')
    } finally {
      setRetrying(false)
    }
  }

  const metrics = runtime?.cluster_metrics || {}
  const outputFiles = output?.files || (selectedJob?.result_summary?.output_files || []).map(path => ({ path, name: path.split('/').pop() }))

  return (
    <PageLayout role={portalRole}>
      <PageHeader
        title="Educational MapReduce"
        description="Run and inspect the engagement-risk aggregation through genuine Hadoop Streaming. No mock execution or fabricated progress is shown."
        actions={<Button variant="secondary" onClick={() => load({ notify: true })} disabled={loading}><IconRefresh size={17} /> Refresh status</Button>}
      />

      {loading ? <div className="mapreduce-loading"><Spinner /> Loading MapReduce status…</div> : null}
      {!loading && error ? <ErrorState title="MapReduce unavailable" message={error} actionLabel="Retry" onAction={() => load({ notify: true })} /> : null}

      {!loading && !error ? (
        <div className="mapreduce-layout">
          <section className="mapreduce-card mapreduce-runtime" aria-labelledby="mapreduce-runtime-title">
            <div className="mapreduce-card-heading">
              <div>
                <span className="mapreduce-eyebrow">Selected execution backend</span>
                <h2 id="mapreduce-runtime-title">{runtime?.display_name}</h2>
                <p className="mapreduce-help">Last checked: {lastUpdatedAt ? lastUpdatedAt.toLocaleString() : 'Not recorded'}. Active jobs are polled every five seconds.</p>
              </div>
              <StatusBadge value={runtime?.effective_mode} />
            </div>

            <dl className="mapreduce-facts">
              <div><dt>Real Hadoop</dt><dd>{runtime?.hadoop_ready ? 'Ready' : 'Unavailable'}</dd></div>
              <div><dt>HDFS storage</dt><dd>{runtime?.storage_status === 'connected' ? 'Connected' : friendly(runtime?.storage_status)}</dd></div>
              <div><dt>YARN</dt><dd>{runtime?.yarn_ready ? 'Ready' : 'Unavailable'}</dd></div>
              <div><dt>Hadoop version</dt><dd>{runtime?.hadoop_version || 'Not reported'}</dd></div>
              <div><dt>Running nodes</dt><dd>{runtime?.yarn_running_nodes ?? 'Not reported'}</dd></div>
              <div><dt>Total virtual cores</dt><dd>{metrics.total_virtual_cores ?? 'Not reported'}</dd></div>
              <div><dt>YARN applications</dt><dd>{metrics.apps_running ?? 'Not reported'} running · {metrics.apps_pending ?? 'Not reported'} pending</dd></div>
              <div><dt>Available memory</dt><dd>{metrics.available_memory_mb != null ? metrics.available_memory_mb + ' MB' : 'Not reported'}</dd></div>
            </dl>

            {!runtime?.hadoop_ready ? (
              <div className="mapreduce-warning" role="alert">
                <IconAlertTriangle size={20} aria-hidden="true" />
                <div>
                  <strong>Real Hadoop execution is blocked</strong>
                  <span>{runtime?.hadoop_reason || 'The Hadoop runtime did not report readiness.'}</span>
                  <span>HDFS connectivity alone stores files; MapReduce also requires a ready YARN runtime, Streaming JAR and Windows Hadoop client dependencies.</span>
                </div>
              </div>
            ) : null}

            <div className="mapreduce-permissions">
              <strong>Role access</strong>
              <span>Administrators and analysts can create, inspect, retry and read verified output. Teachers and students have no MapReduce API access.</span>
            </div>
          </section>

          <section className="mapreduce-card" aria-labelledby="mapreduce-create-title">
            <div className="mapreduce-card-heading">
              <div><span className="mapreduce-eyebrow">New real job</span><h2 id="mapreduce-create-title">Aggregate engagement and risk features</h2></div>
              <IconServerCog size={26} aria-hidden="true" />
            </div>
            <div className="mapreduce-form-grid">
              <label>
                <span>Validated dataset</span>
                <select value={selectedDataset} onChange={event => setSelectedDataset(event.target.value)}>
                  <option value="">Select a stored dataset</option>
                  {datasets.map(dataset => (
                    <option key={dataset.id} value={dataset.id} disabled={!dataset.eligible}>
                      #{dataset.id} · {dataset.name} · {dataset.valid_rows} valid rows{dataset.eligible ? '' : ' · artifact unavailable'}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Execution request</span>
                <select value={requestedMode} onChange={event => setRequestedMode(event.target.value)} disabled>
                  <option value="hadoop">Genuine Hadoop Streaming only</option>
                </select>
              </label>
            </div>

            {selectedDatasetRecord ? (
              <div className="mapreduce-dataset-summary">
                <dl className="mapreduce-facts">
                  <div><dt>Source</dt><dd>{friendly(selectedDatasetRecord.source_type)}</dd></div>
                  <div><dt>Version</dt><dd>{selectedDatasetRecord.version || 'Not recorded'}</dd></div>
                  <div><dt>Rows</dt><dd>{selectedDatasetRecord.valid_rows} valid · {selectedDatasetRecord.invalid_rows || 0} invalid</dd></div>
                  <div><dt>Integrity</dt><dd>{friendly(selectedDatasetRecord.integrity_status)}</dd></div>
                </dl>
                <Button size="sm" variant="secondary" onClick={() => navigate(datasetHistoryPath)}>Open dataset validation history</Button>
              </div>
            ) : null}

            <div className="mapreduce-config">
              <strong>Execution configuration</strong>
              <span>Mapper: {runtime?.job_configuration?.mapper_script || 'Not recorded'}</span>
              <span>Reducer: {runtime?.job_configuration?.reducer_script || 'Not recorded'}</span>
              <span>Input: {runtime?.job_configuration?.input_format || 'Not recorded'}</span>
              <span>Output: {runtime?.job_configuration?.output_format || 'Not recorded'}</span>
              <span>Output base: <code>{runtime?.job_configuration?.output_base_path || 'Not recorded'}</code></span>
            </div>

            <p className="mapreduce-help">The validated HDFS artifact is read without changing database ingestion records. Hadoop shuffle intermediates are temporary runtime data and are not presented as persistent output files.</p>
            <Button onClick={createJob} disabled={executing || !eligibleDatasets.length || !selectedDataset || !runtime?.hadoop_ready}>
              {executing ? <><Spinner size="sm" /> Executing real request…</> : <><IconPlayerPlay size={18} /> Run aggregation</>}
            </Button>
          </section>

          <section className="mapreduce-card mapreduce-history" aria-labelledby="mapreduce-history-title">
            <div className="mapreduce-card-heading">
              <div><span className="mapreduce-eyebrow">Persistent history</span><h2 id="mapreduce-history-title">MapReduce jobs</h2></div>
              <IconDatabase size={25} />
            </div>
            {!jobs.length ? <EmptyState title="No verified jobs yet" message="Run a stored validated dataset to create the first job record." /> : (
              <div className="mapreduce-table-wrap">
                <table>
                  <thead><tr><th>Job</th><th>Mode</th><th>Dataset</th><th>Status</th><th>Real progress</th><th>Records</th><th>Started</th><th>Action</th></tr></thead>
                  <tbody>{jobs.map(job => (
                    <tr key={job.job_id}>
                      <td><strong>{job.job_id}</strong><small>Attempt {job.attempt_number}</small></td>
                      <td>{modeLabel(job.execution_mode)}</td>
                      <td>
                        {job.dataset ? <button type="button" className="mapreduce-link-button" onClick={() => navigate(datasetHistoryPath)}>#{job.dataset.id} · {job.dataset.name}</button> : 'Not recorded'}
                        <small>{job.dataset?.source_type ? friendly(job.dataset.source_type) : 'No linked source evidence'}</small>
                      </td>
                      <td><StatusBadge value={job.status} /></td>
                      <td><JobProgress job={job} /></td>
                      <td>{job.input_record_count || 0} input<small>{job.output_record_count || 0} output · {job.malformed_record_count || 0} malformed</small></td>
                      <td>{dateValue(job.started_at)}</td>
                      <td><Button variant="secondary" size="sm" onClick={() => inspectJob(job)}>Inspect evidence</Button></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </section>

          {selectedJob ? (
            <section className="mapreduce-card mapreduce-detail" aria-labelledby="mapreduce-detail-title">
              <div className="mapreduce-card-heading">
                <div><span className="mapreduce-eyebrow">Job execution evidence</span><h2 id="mapreduce-detail-title">{selectedJob.job_id}</h2></div>
                <StatusBadge value={selectedJob.status} />
              </div>

              <div className="mapreduce-monitoring-card">
                <div><strong>Real progress</strong><JobProgress job={selectedJob} /></div>
                <span>Telemetry source: {friendly(selectedJob.monitoring?.source)}</span>
                <span>YARN application: {selectedJob.monitoring?.application_id || 'Not reported'}</span>
                <span>YARN state: {selectedJob.monitoring?.yarn_state || 'Not reported'}</span>
              </div>

              <dl className="mapreduce-facts">
                <div><dt>Mode</dt><dd>{modeLabel(selectedJob.execution_mode)}</dd></div>
                <div><dt>Verified execution</dt><dd>{selectedJob.verified_execution ? 'Yes' : 'No'}</dd></div>
                <div><dt>Return code</dt><dd>{selectedJob.return_code ?? 'Not recorded'}</dd></div>
                <div><dt>Duration</dt><dd>{selectedJob.duration_seconds != null ? selectedJob.duration_seconds + ' seconds' : 'Not recorded'}</dd></div>
                <div><dt>Queued</dt><dd>{dateValue(selectedJob.queued_at)}</dd></div>
                <div><dt>Started</dt><dd>{dateValue(selectedJob.started_at)}</dd></div>
                <div><dt>Completed</dt><dd>{dateValue(selectedJob.completed_at)}</dd></div>
                <div><dt>Attempt</dt><dd>{selectedJob.attempt_number}</dd></div>
              </dl>

              {selectedJob.dataset ? (
                <div className="mapreduce-evidence-block">
                  <div className="mapreduce-card-heading">
                    <div><strong>Linked dataset #{selectedJob.dataset.id}</strong><span>{selectedJob.dataset.name}</span></div>
                    <Button size="sm" variant="secondary" onClick={() => navigate(datasetHistoryPath)}>View ingestion and validation</Button>
                  </div>
                  <dl className="mapreduce-facts">
                    <div><dt>Source</dt><dd>{friendly(selectedJob.dataset.source_type)}</dd></div>
                    <div><dt>Version</dt><dd>{selectedJob.dataset.version || 'Not recorded'}</dd></div>
                    <div><dt>Quality</dt><dd>{selectedJob.dataset.valid_rows} valid · {selectedJob.dataset.invalid_rows} invalid · {selectedJob.dataset.duplicate_rows} duplicate</dd></div>
                    <div><dt>Integrity</dt><dd>{friendly(selectedJob.dataset.integrity_status)}</dd></div>
                  </dl>
                </div>
              ) : (
                <div className="mapreduce-warning"><IconAlertTriangle size={20} /><div><strong>Legacy record has no dataset evidence</strong><span>The historical row predates the verified dataset/job contract and cannot be treated as a completed Hadoop execution.</span></div></div>
              )}

              <div className="mapreduce-config">
                <strong>Mapper and reducer</strong>
                <span>Job type: {friendly(selectedJob.job_type)}</span>
                <span>Mapper: {selectedJob.execution_configuration?.mapper_script || 'Not recorded'}</span>
                <span>Reducer: {selectedJob.execution_configuration?.reducer_script || 'Not recorded'}</span>
                <span>Input/output format: {selectedJob.execution_configuration?.input_format || 'Not recorded'} → {selectedJob.execution_configuration?.output_format || 'Not recorded'}</span>
              </div>

              <div className="mapreduce-paths">
                <div><span>Input file</span><code>{selectedJob.input_path || 'Not recorded'}</code></div>
                <div><span>Output directory</span><code>{selectedJob.output_path || 'Not recorded'}</code></div>
              </div>

              {selectedJob.error ? <div className="mapreduce-log is-error"><strong>Recorded failure</strong><pre>{selectedJob.error}</pre></div> : null}
              <div className="mapreduce-log"><strong>Standard error / warnings</strong><pre>{selectedJob.stderr_log || 'No stderr text was recorded.'}</pre></div>
              <div className="mapreduce-log"><strong>Standard output</strong><pre>{selectedJob.stdout_log || 'No stdout text was recorded.'}</pre></div>

              {selectedJob.corrective_action ? (
                <div className="mapreduce-warning"><IconAlertTriangle size={20} /><div><strong>Corrective action</strong><span>{selectedJob.corrective_action}</span></div></div>
              ) : null}

              <div className="mapreduce-evidence-block">
                <strong>Output files</strong>
                {outputFiles.length ? (
                  <ul>{outputFiles.map(file => <li key={file.path || file.name}><code>{file.path || file.name}</code>{file.length != null ? <span>{file.length} bytes</span> : null}</li>)}</ul>
                ) : <p>No verified output file is recorded for this job.</p>}
                <p><strong>Intermediate records:</strong> Hadoop mapper/shuffle intermediates are temporary execution data. Only diagnostics and final part files are persisted by this workflow.</p>
              </div>

              {output?.preview?.length ? (
                <div className="mapreduce-output">
                  <h3><IconCheck size={19} /> Verified output preview</h3>
                  <div className="mapreduce-table-wrap"><table><thead><tr><th>Student</th><th>Attendance avg</th><th>Assignment avg</th><th>LMS total</th><th>Engagement avg</th><th>Score avg</th><th>Records</th></tr></thead><tbody>
                    {output.preview.map(row => <tr key={row.student_id}><td>{row.student_id}</td><td>{row.average_attendance}</td><td>{row.average_assignment_completion}</td><td>{row.lms_activity_total}</td><td>{row.average_engagement}</td><td>{row.average_current_score}</td><td>{row.record_count}</td></tr>)}
                  </tbody></table></div>
                </div>
              ) : null}

              {!['queued', 'running', 'legacy_unverified'].includes(selectedJob.status) ? (
                <Button variant="secondary" onClick={retryJob} disabled={retrying || !runtime?.hadoop_ready}><IconRepeat size={17} /> {retrying ? 'Retrying…' : 'Retry after correcting runtime'}</Button>
              ) : null}
            </section>
          ) : null}
        </div>
      ) : null}
    </PageLayout>
  )
}

export default MapReduceJobs
