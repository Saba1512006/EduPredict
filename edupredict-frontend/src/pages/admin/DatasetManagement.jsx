import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  IconAlertTriangle,
  IconCheck,
  IconDatabase,
  IconDownload,
  IconEye,
  IconFileSpreadsheet,
  IconRefresh,
  IconSearch,
  IconServer,
  IconUpload,
  IconX
} from '@tabler/icons-react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import Button from '../../components/ui/Button'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import EmptyState from '../../components/ui/EmptyState'
import ErrorState from '../../components/ui/ErrorState'
import Spinner from '../../components/ui/Spinner'
import { useAuth } from '../../hooks/useAuth'
import ingestionService from '../../services/ingestionService'
import storageService from '../../services/storageService'
import showToast from '../../components/ui/Toast'
import './DatasetManagement.css'

const PREVIEW_COLUMNS = [
  'student_id',
  'full_name',
  'course',
  'semester',
  'current_score',
  'attendance_percentage',
  'dropout_status'
]

const SOURCE_TYPES = [
  { value: 'csv_upload', label: 'CSV upload' },
  { value: 'lms_csv_export', label: 'LMS CSV export' },
  { value: 'api_csv', label: 'API CSV upload' },
  { value: 'xlsx_upload', label: 'Excel XLSX upload' },
  { value: 'lms_xlsx_export', label: 'LMS XLSX export' },
]

function formatBytes(bytes) {
  if (bytes === null || bytes === undefined) return 'Not recorded'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatDate(value) {
  if (!value) return 'Not recorded'
  return new Date(value).toLocaleString()
}

function displayValue(value) {
  if (value === null || value === undefined || value === '') return 'Not recorded'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  return String(value)
}

function statusLabel(value) {
  return String(value || 'unknown').replaceAll('_', ' ')
}

function QualityCard({ label, value, tone = 'neutral' }) {
  return (
    <div className={`ingestion-quality-card is-${tone}`}>
      <span>{label}</span>
      <strong>{value ?? 0}</strong>
    </div>
  )
}

function StateBadge({ status }) {
  return <span className={`ingestion-status is-${status || 'unknown'}`}>{statusLabel(status)}</span>
}

function storageLabel(dataset) {
  if (dataset.storage_backend === 'hdfs' && dataset.storage_status === 'stored') return 'HDFS'
  if (dataset.storage_backend === 'local_demo' || dataset.storage_status === 'local_demo') return 'Local Demo Storage'
  if (dataset.storage_status === 'disabled') return 'Storage Disabled'
  if (dataset.storage_status === 'unavailable') return 'Storage Unavailable'
  if (dataset.storage_status === 'failed') return 'Storage Failed'
  return 'Storage Pending'
}

export function DatasetManagement() {
  const { user } = useAuth()
  const portalRole = ['analyst', 'analyst_agent'].includes(user?.role) ? 'analyst' : 'admin'
  const fileInputRef = useRef(null)
  const [selectedFiles, setSelectedFiles] = useState([])
  const [sourceType, setSourceType] = useState('csv_upload')
  const [changeLog, setChangeLog] = useState('')
  const [dragActive, setDragActive] = useState(false)
  const [validation, setValidation] = useState(null)
  const [batchResults, setBatchResults] = useState([])
  const [allRejectedRows, setAllRejectedRows] = useState(null)
  const [loadingRejected, setLoadingRejected] = useState(false)
  const [jobInspection, setJobInspection] = useState(null)
  const [inspectingJobId, setInspectingJobId] = useState(null)
  const [completion, setCompletion] = useState(null)
  const [datasets, setDatasets] = useState([])
  const [jobs, setJobs] = useState([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [validating, setValidating] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [downloadingJobId, setDownloadingJobId] = useState(null)
  const [retryingDatasetId, setRetryingDatasetId] = useState(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [error, setError] = useState(null)
  const [historyFilters, setHistoryFilters] = useState({ search: '', status: '', sourceType: '', dateFrom: '' })

  const selectedFile = selectedFiles[0] || null

  const canConfirm = validation?.validation_status === 'validated' && !completion
  const quality = useMemo(() => validation ? [
    ['Total', validation.total_rows, 'neutral'],
    ['Valid', validation.valid_rows, 'success'],
    ['Invalid', validation.invalid_rows, validation.invalid_rows ? 'danger' : 'neutral'],
    ['Duplicates', validation.duplicate_rows, validation.duplicate_rows ? 'warning' : 'neutral'],
    ['Existing conflicts', validation.existing_record_conflicts, validation.existing_record_conflicts ? 'warning' : 'neutral']
  ] : [], [validation])
  const filteredDatasets = useMemo(() => datasets.filter((dataset) => {
    const search = historyFilters.search.trim().toLowerCase()
    if (search && !String(dataset.original_filename || '').toLowerCase().includes(search)) return false
    if (historyFilters.status && dataset.status !== historyFilters.status) return false
    if (historyFilters.sourceType && dataset.source_type !== historyFilters.sourceType) return false
    if (historyFilters.dateFrom && new Date(dataset.created_at) < new Date(`${historyFilters.dateFrom}T00:00:00`)) return false
    return true
  }), [datasets, historyFilters])
  const filteredJobs = useMemo(() => jobs.filter((job) => {
    const search = historyFilters.search.trim().toLowerCase()
    if (search && !String(job.original_filename || '').toLowerCase().includes(search)) return false
    if (historyFilters.status && job.status !== historyFilters.status) return false
    if (historyFilters.sourceType && job.source_type !== historyFilters.sourceType) return false
    if (historyFilters.dateFrom && new Date(job.created_at) < new Date(`${historyFilters.dateFrom}T00:00:00`)) return false
    return true
  }), [jobs, historyFilters])

  const loadHistory = async ({ notify = false } = {}) => {
    setHistoryLoading(true)
    setError(null)
    try {
      const [datasetResponse, jobResponse] = await Promise.all([
        ingestionService.listDatasets(),
        ingestionService.listIngestionJobs()
      ])
      setDatasets(datasetResponse.data.datasets)
      setJobs(jobResponse.data.ingestion_jobs)
      if (notify) showToast.success('Dataset and ingestion history refreshed successfully.')
    } catch (requestError) {
      const status = requestError.response?.status
      setError({
        title: status === 403 ? 'Permission denied' : 'Backend unavailable',
        message: requestError.response?.data?.error?.message ||
          'Dataset history could not be loaded from the API.',
        status
      })
      if (notify) showToast.error(requestError.response?.data?.error?.message || 'Dataset history refresh failed.')
    } finally {
      setHistoryLoading(false)
    }
  }

  useEffect(() => {
    loadHistory()
  }, [])

  const chooseFiles = (files) => {
    setSelectedFiles(Array.from(files || []))
    setValidation(null)
    setBatchResults([])
    setAllRejectedRows(null)
    setCompletion(null)
    setError(null)
  }

  const onDrop = (event) => {
    event.preventDefault()
    setDragActive(false)
    chooseFiles(event.dataTransfer.files)
  }

  const validateSelectedFile = async () => {
    if (!selectedFiles.length) return
    setValidating(true)
    setValidation(null)
    setCompletion(null)
    setError(null)
    try {
      const metadata = { sourceType, changeLog }
      if (selectedFiles.length === 1) {
        const response = await ingestionService.validateDataset(selectedFile, metadata)
        setValidation(response.data)
        showToast.success(response.message)
      } else {
        const response = await ingestionService.validateDatasetBatch(selectedFiles, metadata)
        const results = response.data.results || []
        setBatchResults(results)
        const firstReviewable = results.find((item) => item.data)?.data || null
        setValidation(firstReviewable)
        showToast[response.data.failed ? 'info' : 'success'](response.message)
      }
      await loadHistory()
    } catch (requestError) {
      const payload = requestError.response?.data
      if (payload?.data) setValidation(payload.data)
      setError({
        title: requestError.response?.status === 403 ? 'Permission denied' : 'Validation failed',
        message: payload?.error?.message || 'The backend could not validate this dataset.',
        status: requestError.response?.status
      })
      if (payload?.data) await loadHistory()
    } finally {
      setValidating(false)
    }
  }

  const inspectAllRejected = async (jobId = validation?.ingestion_job_id) => {
    if (!jobId) return
    setLoadingRejected(true)
    try {
      const response = await ingestionService.getRejectedRows(jobId)
      setAllRejectedRows(response.data.rejected_rows || [])
    } catch (requestError) {
      setError({
        title: 'Rejected rows unavailable',
        message: requestError.response?.data?.error?.message || 'Rejected-row details could not be loaded.',
        status: requestError.response?.status
      })
    } finally {
      setLoadingRejected(false)
    }
  }

  const inspectHistoryJob = async (job) => {
    setInspectingJobId(job.ingestion_job_id)
    setError(null)
    try {
      const [detailResponse, rejectedResponse] = await Promise.all([
        ingestionService.getIngestionJob(job.ingestion_job_id),
        job.invalid_rows > 0
          ? ingestionService.getRejectedRows(job.ingestion_job_id)
          : Promise.resolve({ data: { rejected_rows: [] } })
      ])
      setJobInspection({
        ...detailResponse.data,
        rejected_rows: rejectedResponse.data.rejected_rows || []
      })
    } catch (requestError) {
      setError({
        title: 'Job details unavailable',
        message: requestError.response?.data?.error?.message || 'The ingestion job could not be inspected.',
        status: requestError.response?.status
      })
    } finally {
      setInspectingJobId(null)
    }
  }

  const confirmIngestion = async () => {
    if (!canConfirm) return
    setConfirming(true)
    setError(null)
    try {
      const response = await ingestionService.confirmIngestion(validation.ingestion_job_id)
      setCompletion(response.data)
      showToast.success(response.message)
      await loadHistory()
    } catch (requestError) {
      setError({
        title: 'Ingestion failed',
        message: requestError.response?.data?.error?.message ||
          'The database transaction could not be completed.',
        status: requestError.response?.status
      })
    } finally {
      setConfirming(false)
    }
  }

  const downloadRejected = async (jobId = validation?.ingestion_job_id) => {
    if (!jobId) return
    setDownloading(true)
    setDownloadingJobId(jobId)
    try {
      const { blob, filename } = await ingestionService.downloadRejectedRows(
        jobId
      )
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      showToast.success('Rejected rows downloaded.')
    } catch (requestError) {
      setError({
        title: 'Download failed',
        message: requestError.response?.data?.error?.message ||
          'Rejected rows could not be downloaded.',
        status: requestError.response?.status
      })
    } finally {
      setDownloading(false)
      setDownloadingJobId(null)
    }
  }

  const retryDatasetStorage = async (dataset, file = null) => {
    setRetryingDatasetId(dataset.dataset_id)
    setError(null)
    try {
      const response = await storageService.retryDatasetStorage(dataset.dataset_id, file)
      showToast.success(response.message)
      await loadHistory()
    } catch (requestError) {
      const code = requestError.response?.data?.error?.code
      setError({
        title: 'Storage retry failed',
        message: code === 'SOURCE_ARTIFACT_REQUIRED'
          ? 'This older dataset has no staged source bytes. Select its original checksum-matching CSV/XLSX file to retry storage.'
          : requestError.response?.data?.error?.message || 'Dataset artifacts could not be stored.',
        status: requestError.response?.status
      })
    } finally {
      setRetryingDatasetId(null)
    }
  }

  return (
    <PageLayout role={portalRole}>
      <PageHeader
        title="Educational Data Ingestion"
        description="Validate genuine CSV, XLSX or LMS-export data, inspect every rejection, and explicitly confirm transactional persistence."
        actions={
          <Button variant="secondary" size="sm" onClick={() => loadHistory({ notify: true })} disabled={historyLoading}>
            <IconRefresh size={16} aria-hidden="true" /> Refresh history
          </Button>
        }
      />

      <div className="ingestion-summary" aria-label="Dataset history summary">
        <div><span>Datasets</span><strong>{datasets.length}</strong></div>
        <div><span>Jobs</span><strong>{jobs.length}</strong></div>
        <div><span>Validated</span><strong>{jobs.filter((job) => job.status === 'validated').length}</strong></div>
        <div><span>Completed</span><strong>{jobs.filter((job) => job.status === 'completed').length}</strong></div>
      </div>

      <div className="ingestion-access-note" role="note">
        <strong>{portalRole === 'admin' ? 'Administrator scope' : 'Analyst scope'}</strong>
        <span>{portalRole === 'admin' ? 'All authorized ingestion history is visible.' : 'Only datasets and jobs uploaded by your analyst account are returned by the backend.'} Teachers and students cannot access bulk ingestion.</span>
      </div>

      {error && (
        <div className="ingestion-error" role="alert">
          <IconAlertTriangle size={20} aria-hidden="true" />
          <div><strong>{error.title}</strong><p>{error.message}</p></div>
          <Button variant="secondary" size="sm" onClick={() => setError(null)}>Dismiss</Button>
        </div>
      )}

      <section className="ingestion-panel" aria-labelledby="upload-heading">
        <div className="ingestion-panel-heading">
          <div>
            <span className="ingestion-step">Step 1</span>
            <h2 id="upload-heading">Upload and validate</h2>
          </div>
          <p>CSV (UTF-8/BOM) or XLSX · maximum 10 MB · local limit 50,000 rows</p>
        </div>

        <div className="ingestion-upload-metadata">
          <label htmlFor="dataset-source-type">
            <span>Dataset source</span>
            <select id="dataset-source-type" value={sourceType} onChange={(event) => setSourceType(event.target.value)}>
              {SOURCE_TYPES.map((source) => <option key={source.value} value={source.value}>{source.label}</option>)}
            </select>
            <small>XLSX reads the active worksheet only; extra worksheets are reported as a validation warning.</small>
          </label>
          <label htmlFor="dataset-change-log">
            <span>Version change log</span>
            <input id="dataset-change-log" value={changeLog} maxLength={2000} onChange={(event) => setChangeLog(event.target.value)} placeholder="What changed since the previous file?" />
            <small>Stored with the dataset version; leave blank only when there is no note to record.</small>
          </label>
        </div>

        <div
          className={`ingestion-dropzone ${dragActive ? 'is-active' : ''}`}
          role="button"
          tabIndex={0}
          aria-label="Choose educational CSV or XLSX files"
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              fileInputRef.current?.click()
            }
          }}
          onDragEnter={(event) => { event.preventDefault(); setDragActive(true) }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={() => setDragActive(false)}
          onDrop={onDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            multiple
            onChange={(event) => chooseFiles(event.target.files)}
            hidden
          />
          {selectedFiles.length ? <IconFileSpreadsheet size={38} aria-hidden="true" /> : <IconUpload size={38} aria-hidden="true" />}
          <strong>{selectedFiles.length ? `${selectedFiles.length} dataset file${selectedFiles.length === 1 ? '' : 's'} selected` : 'Drop CSV or XLSX files here, or choose files'}</strong>
          <span>{selectedFiles.length ? `${selectedFiles.map((file) => file.name).join(' · ')} · ${formatBytes(selectedFiles.reduce((total, file) => total + file.size, 0))}` : 'No student or academic record is persisted during validation.'}</span>
        </div>

        <div className="ingestion-requirements">
          <strong>General required columns</strong>
          <span>student_id, full_name, course, semester</span>
          <small>New student IDs also require email. Prediction fields are optional but reported when missing.</small>
        </div>

        <div className="ingestion-actions">
          {selectedFiles.length > 0 && (
            <Button variant="ghost" onClick={() => chooseFiles([])} disabled={validating}>
              <IconX size={16} aria-hidden="true" /> Clear
            </Button>
          )}
          <Button onClick={validateSelectedFile} disabled={!selectedFiles.length || validating}>
            {validating ? <><Spinner size="sm" /> Validating…</> : <><IconCheck size={17} aria-hidden="true" /> Validate {selectedFiles.length > 1 ? `${selectedFiles.length} datasets` : 'dataset'}</>}
          </Button>
        </div>
      </section>

      {batchResults.length > 0 && (
        <section className="ingestion-panel" aria-labelledby="batch-results-heading">
          <div className="ingestion-panel-heading"><div><span className="ingestion-step">Bulk API result</span><h2 id="batch-results-heading">Batch validation results</h2></div></div>
          <div className="ingestion-batch-results">
            {batchResults.map((result, index) => (
              <article key={`${result.filename}-${index}`} className={result.success ? 'is-success' : 'is-failed'}>
                <div><strong>{result.filename || 'Unnamed file'}</strong><span>{result.success ? `${result.data.valid_rows} valid · ${result.data.invalid_rows} rejected` : result.error?.message}</span></div>
                {result.data && <Button size="sm" variant="secondary" onClick={() => { setValidation(result.data); setCompletion(null); setAllRejectedRows(null) }}>Review</Button>}
              </article>
            ))}
          </div>
        </section>
      )}

      {validation && (
        <section className="ingestion-panel" aria-labelledby="validation-heading">
          <div className="ingestion-panel-heading">
            <div>
              <span className="ingestion-step">Backend validation</span>
              <h2 id="validation-heading">{validation.original_filename}</h2>
            </div>
            <StateBadge status={validation.validation_status} />
          </div>

          <dl className="ingestion-validation-metadata">
            <div><dt>Source</dt><dd>{validation.source_label || validation.source_type || 'Not recorded'}</dd></div>
            <div><dt>Version</dt><dd>v{validation.version_number || 1}{validation.previous_dataset_id ? ` · follows dataset #${validation.previous_dataset_id}` : ' · initial version'}</dd></div>
            <div><dt>Uploaded by</dt><dd>{validation.uploaded_by?.name || validation.uploaded_by?.email || 'Not recorded'}</dd></div>
            <div><dt>Uploaded</dt><dd>{formatDate(validation.created_at)}</dd></div>
            <div><dt>File size</dt><dd>{formatBytes(validation.file_size_bytes)}</dd></div>
            <div><dt>Change log</dt><dd>{validation.change_log || 'Not recorded'}</dd></div>
          </dl>

          <div className="ingestion-quality-grid">
            {quality.map(([label, value, tone]) => (
              <QualityCard key={label} label={label} value={value} tone={tone} />
            ))}
          </div>

          <div className="ingestion-detail-grid">
            <div>
              <h3>Detected and normalized columns</h3>
              <div className="ingestion-chips">
                {validation.normalized_columns?.map((column) => <span key={column}>{column}</span>)}
              </div>
            </div>
            <div>
              <h3>Alias mappings</h3>
              {validation.mapped_aliases?.length ? (
                <ul className="ingestion-plain-list">
                  {validation.mapped_aliases.map((mapping) => (
                    <li key={`${mapping.source}-${mapping.canonical}`}>
                      <code>{mapping.source}</code> → <code>{mapping.canonical}</code>
                    </li>
                  ))}
                </ul>
              ) : <p className="ingestion-muted">No aliases were required.</p>}
            </div>
          </div>

          <div className="ingestion-table-section">
            <h3>Automatic cleaning and preprocessing log</h3>
            <p className="ingestion-muted">These counts are produced by the backend validator. Missing optional values remain null; invalid mandatory values are rejected rather than replaced.</p>
            <div className="ingestion-preprocessing-log">
              {validation.preprocessing_log?.map((entry) => (
                <article key={entry.operation}>
                  <strong>{entry.operation.replaceAll('_', ' ')}</strong>
                  <span>{entry.affected_values} affected value(s)</span>
                  <p>{entry.description}</p>
                </article>
              ))}
              {!validation.preprocessing_log?.length && <p className="ingestion-muted">No preprocessing log was recorded for this historical validation.</p>}
            </div>
          </div>

          <div className="ingestion-detail-grid">
            <div>
              <h3>Missing values</h3>
              <ul className="ingestion-plain-list">
                {Object.entries(validation.missing_value_counts || {}).filter(([, count]) => count > 0).map(([column, count]) => (
                  <li key={column}><code>{column}</code><strong>{count}</strong></li>
                ))}
                {!Object.values(validation.missing_value_counts || {}).some((count) => count > 0) && (
                  <li className="ingestion-muted">No missing values detected.</li>
                )}
              </ul>
            </div>
            <div>
              <h3>Warnings</h3>
              <ul className="ingestion-warning-list">
                {validation.warnings?.map((warning, index) => <li key={`${warning}-${index}`}>{warning}</li>)}
                {!validation.warnings?.length && <li>No warnings.</li>}
              </ul>
            </div>
          </div>

          <div className="ingestion-table-section">
            <h3>Sample preview before ingestion confirmation</h3>
            <div className="ingestion-table-wrap">
              <table>
                <thead><tr><th>Row</th>{PREVIEW_COLUMNS.map((column) => <th key={column}>{column}</th>)}<th>Result</th></tr></thead>
                <tbody>
                  {validation.preview_rows?.map((row) => (
                    <tr key={row.row_number}>
                      <td>{row.row_number}</td>
                      {PREVIEW_COLUMNS.map((column) => <td key={column}>{displayValue(row.data?.[column])}</td>)}
                      <td>{row.valid ? <span className="ingestion-row-valid">Valid</span> : <span className="ingestion-row-invalid">Rejected</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="ingestion-table-section">
            <div className="ingestion-section-actions">
              <h3>Rejected-row preview</h3>
              {validation.invalid_rows > 0 && (
                <div className="ingestion-inline-actions">
                  <Button variant="secondary" size="sm" onClick={() => inspectAllRejected()} disabled={loadingRejected}>
                    <IconEye size={16} aria-hidden="true" /> {loadingRejected ? 'Loading…' : `View all ${validation.invalid_rows}`}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => downloadRejected()} disabled={downloading}>
                    <IconDownload size={16} aria-hidden="true" /> {downloading ? 'Preparing…' : 'Download error log CSV'}
                  </Button>
                </div>
              )}
            </div>
            {validation.rejected_row_preview?.length ? (
              <div className="ingestion-rejections">
                {validation.rejected_row_preview.map((row) => (
                  <article key={row.row_number}>
                    <strong>Row {row.row_number}{row.student_id ? ` · ${row.student_id}` : ''}</strong>
                    <div>{row.error_codes.map((code, index) => <code key={`${code}-${index}`}>{code}</code>)}</div>
                    <ul>{row.reasons.map((reason, index) => <li key={`${reason}-${index}`}>{reason}</li>)}</ul>
                  </article>
                ))}
              </div>
            ) : <p className="ingestion-muted">No rejected rows.</p>}
            {allRejectedRows && (
              <div className="ingestion-all-rejections" aria-live="polite">
                <h4>Complete rejected-row log ({allRejectedRows.length})</h4>
                {allRejectedRows.map((row) => (
                  <article key={row.row_number}>
                    <strong>Row {row.row_number}{row.student_id ? ` · ${row.student_id}` : ''}</strong>
                    <span>{row.error_codes.join(', ')}</span>
                    <ul>{row.reasons.map((reason, index) => <li key={`${reason}-${index}`}>{reason}</li>)}</ul>
                    <details><summary>Safe row data</summary><pre>{JSON.stringify(row.row_data, null, 2)}</pre></details>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {validation && (
        <section className="ingestion-panel" aria-labelledby="confirm-heading">
          <div className="ingestion-panel-heading">
            <div>
              <span className="ingestion-step">Step 2</span>
              <h2 id="confirm-heading">Confirm transactional ingestion</h2>
            </div>
          </div>
          <p className="ingestion-confirm-copy">
            Confirmation will persist {validation.valid_rows} valid row(s). Existing student IDs receive only allowed profile updates and new immutable academic, attendance, LMS and outcome records. {validation.invalid_rows} rejected row(s) remain excluded.
          </p>
          <Button onClick={() => setConfirmOpen(true)} disabled={!canConfirm || confirming}>
            {confirming ? <><Spinner size="sm" /> Ingesting…</> : 'Confirm ingestion'}
          </Button>
        </section>
      )}

      {completion && (
        <section className="ingestion-completion" role="status" aria-live="polite">
          <IconCheck size={28} aria-hidden="true" />
          <div><strong>Ingestion completed</strong><p>Database transaction committed at {formatDate(completion.completed_at)}.</p></div>
          <div className="ingestion-result-counts">
            <span>Inserted <strong>{completion.inserted}</strong></span>
            <span>Updated <strong>{completion.updated}</strong></span>
            <span>Skipped <strong>{completion.skipped}</strong></span>
            <span>Rejected <strong>{completion.rejected}</strong></span>
          </div>
        </section>
      )}

      <section className="ingestion-panel" aria-labelledby="history-heading">
        <div className="ingestion-panel-heading">
          <div><span className="ingestion-step">Persistent history</span><h2 id="history-heading">Datasets and ingestion jobs</h2></div>
        </div>
        <div className="ingestion-notification-note" role="note">
          <strong>Real dashboard notifications</strong>
          <span>Validated, completed and failed job events are generated from persisted backend job states and delivered through controlled polling to the header notification bell.</span>
        </div>
        <div className="ingestion-history-filters" aria-label="History filters">
          <label><span>Search filename</span><div><IconSearch size={16} /><input value={historyFilters.search} onChange={(event) => setHistoryFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Search datasets and jobs" /></div></label>
          <label><span>Status</span><select value={historyFilters.status} onChange={(event) => setHistoryFilters((current) => ({ ...current, status: event.target.value }))}><option value="">All statuses</option><option value="validated">Validated</option><option value="completed">Completed</option><option value="validation_failed">Validation failed</option><option value="failed">Failed</option></select></label>
          <label><span>Source</span><select value={historyFilters.sourceType} onChange={(event) => setHistoryFilters((current) => ({ ...current, sourceType: event.target.value }))}><option value="">All sources</option>{SOURCE_TYPES.map((source) => <option key={source.value} value={source.value}>{source.label}</option>)}</select></label>
          <label><span>From date</span><input type="date" value={historyFilters.dateFrom} onChange={(event) => setHistoryFilters((current) => ({ ...current, dateFrom: event.target.value }))} /></label>
          <Button variant="ghost" size="sm" onClick={() => setHistoryFilters({ search: '', status: '', sourceType: '', dateFrom: '' })}>Clear filters</Button>
        </div>
        {historyLoading ? (
          <div className="ingestion-loading" role="status"><Spinner /> Loading backend history…</div>
        ) : error?.status === 403 ? (
          <ErrorState title="Permission denied" description={error.message} />
        ) : datasets.length === 0 && jobs.length === 0 ? (
          <EmptyState title="No ingestion history" description="Validated datasets will appear here after the first upload." icon={<IconDatabase size={42} />} />
        ) : (
          <>
          {jobInspection && (
            <div className="ingestion-job-inspector" aria-live="polite">
              <div className="ingestion-section-actions"><div><span className="ingestion-step">Selected job</span><h3>Job #{jobInspection.ingestion_job_id} · {jobInspection.original_filename}</h3></div><Button variant="ghost" size="sm" onClick={() => setJobInspection(null)}>Close</Button></div>
              <dl><div><dt>Status</dt><dd><StateBadge status={jobInspection.status} /></dd></div><div><dt>Source</dt><dd>{jobInspection.source_label}</dd></div><div><dt>Requested by</dt><dd>{jobInspection.requested_by?.name || jobInspection.requested_by?.email || 'Not recorded'}</dd></div><div><dt>Created</dt><dd>{formatDate(jobInspection.created_at)}</dd></div><div><dt>Validated</dt><dd>{formatDate(jobInspection.validated_at)}</dd></div><div><dt>Completed</dt><dd>{formatDate(jobInspection.completed_at)}</dd></div></dl>
              {jobInspection.failure_reason && <p role="alert"><strong>Failure:</strong> {jobInspection.failure_reason}</p>}
              {jobInspection.validation_summary?.preview_rows?.length > 0 && <div className="ingestion-table-wrap"><table><thead><tr><th>Row</th><th>Student</th><th>Result</th><th>Reasons</th></tr></thead><tbody>{jobInspection.validation_summary.preview_rows.map((row) => <tr key={row.row_number}><td>{row.row_number}</td><td>{row.data?.student_id || 'Not recorded'}</td><td>{row.valid ? 'Valid' : 'Rejected'}</td><td>{row.reasons?.join(' · ') || 'None'}</td></tr>)}</tbody></table></div>}
              {jobInspection.rejected_rows?.length > 0 && <div className="ingestion-inspector-rejections"><strong>All rejected rows ({jobInspection.rejected_rows.length})</strong>{jobInspection.rejected_rows.map((row) => <p key={row.row_number}>Row {row.row_number}: {row.reasons.join(' ')}</p>)}</div>}
            </div>
          )}
          <div className="ingestion-history-grid">
            <div className="ingestion-table-section">
              <h3>Dataset history</h3>
              <div className="ingestion-table-wrap">
                <table>
                  <thead><tr><th>ID / version</th><th>File / change</th><th>Source</th><th>Uploaded by</th><th>Rows</th><th>Ingestion</th><th>Storage</th><th>Created</th></tr></thead>
                  <tbody>{filteredDatasets.map((dataset) => (
                    <tr key={dataset.dataset_id}>
                      <td>#{dataset.dataset_id}<small>{dataset.version_label || `v${dataset.version_number || 1}`}{dataset.previous_dataset_id ? ` · previous #${dataset.previous_dataset_id}` : ''}</small></td>
                      <td><strong>{dataset.original_filename}</strong><small>{formatBytes(dataset.file_size_bytes)}</small><small>{dataset.change_log || 'Change log not recorded'}</small></td>
                      <td>{dataset.source_label || dataset.source_type || 'Not recorded'}</td>
                      <td>{dataset.uploaded_by?.name || dataset.uploaded_by?.email || 'Not recorded'}</td>
                      <td>{dataset.valid_rows}/{dataset.total_rows}</td><td><StateBadge status={dataset.status} /></td>
                      <td>
                        <details className="ingestion-storage-detail">
                          <summary><IconServer size={15} aria-hidden="true" /> {storageLabel(dataset)}</summary>
                          <dl>
                            <div><dt>Status</dt><dd>{statusLabel(dataset.storage_status || 'pending')}</dd></div>
                            <div><dt>Integrity</dt><dd>{statusLabel(dataset.integrity_status || 'unverified')}</dd></div>
                            <div><dt>Last attempt</dt><dd>{formatDate(dataset.storage_attempted_at)}</dd></div>
                            <div><dt>Stored size</dt><dd>{formatBytes(dataset.stored_size_bytes)}</dd></div>
                            <div><dt>Source checksum</dt><dd><code>{dataset.source_checksum || dataset.checksum || 'Not recorded'}</code></dd></div>
                          </dl>
                          {[dataset.raw_storage_path, dataset.validated_storage_path, dataset.rejected_storage_path, dataset.metadata_storage_path].filter(Boolean).length > 0 && (
                            <ul>
                              {dataset.raw_storage_path && <li><strong>Raw</strong><code>{dataset.raw_storage_path}</code></li>}
                              {dataset.validated_storage_path && <li><strong>Validated</strong><code>{dataset.validated_storage_path}</code></li>}
                              {dataset.rejected_storage_path && <li><strong>Rejected</strong><code>{dataset.rejected_storage_path}</code></li>}
                              {dataset.metadata_storage_path && <li><strong>Metadata</strong><code>{dataset.metadata_storage_path}</code></li>}
                            </ul>
                          )}
                          {dataset.storage_error && <p role="alert">{dataset.storage_error}</p>}
                          <div className="ingestion-storage-actions">
                            <Button variant="secondary" size="sm" disabled={retryingDatasetId === dataset.dataset_id} onClick={() => retryDatasetStorage(dataset)}>
                              {retryingDatasetId === dataset.dataset_id ? 'Retrying…' : 'Retry storage'}
                            </Button>
                            <label className="btn btn-ghost btn-sm">
                              Select original file
                              <input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={(event) => {
                                const file = event.target.files?.[0]
                                event.target.value = ''
                                if (file) retryDatasetStorage(dataset, file)
                              }} />
                            </label>
                          </div>
                        </details>
                      </td>
                      <td>{formatDate(dataset.created_at)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              {filteredDatasets.length === 0 && <p className="ingestion-muted">No datasets match these filters.</p>}
            </div>
            <div className="ingestion-table-section">
              <h3>Ingestion-job history</h3>
              <div className="ingestion-table-wrap">
                <table>
                  <thead><tr><th>Job</th><th>File / source</th><th>Requested by</th><th>Accepted</th><th>Rejected</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead>
                  <tbody>{filteredJobs.map((job) => (
                    <tr key={job.ingestion_job_id}>
                      <td>#{job.ingestion_job_id}<small>Dataset #{job.dataset_id}</small></td><td>{job.original_filename}<small>{job.source_label || job.source_type || 'Not recorded'}</small></td><td>{job.requested_by?.name || job.requested_by?.email || 'Not recorded'}</td><td>{job.valid_rows}</td><td>{job.invalid_rows}</td><td><StateBadge status={job.status} /></td><td>{formatDate(job.created_at)}</td><td><div className="ingestion-inline-actions"><Button variant="secondary" size="sm" onClick={() => inspectHistoryJob(job)} disabled={inspectingJobId === job.ingestion_job_id}><IconEye size={15} /> {inspectingJobId === job.ingestion_job_id ? 'Loading…' : 'Details'}</Button>{job.invalid_rows > 0 && <Button variant="ghost" size="sm" onClick={() => downloadRejected(job.ingestion_job_id)} disabled={downloadingJobId === job.ingestion_job_id}><IconDownload size={15} /> Error CSV</Button>}</div></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              {filteredJobs.length === 0 && <p className="ingestion-muted">No ingestion jobs match these filters.</p>}
            </div>
          </div>
          </>
        )}
      </section>

      <ConfirmDialog
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={confirmIngestion}
        title="Confirm educational data ingestion"
        message={`Persist ${validation?.valid_rows || 0} validated row(s) in one database transaction? Rejected rows will remain excluded and downloadable.`}
        confirmText="Confirm ingestion"
        variant="primary"
      />
    </PageLayout>
  )
}

export default DatasetManagement
