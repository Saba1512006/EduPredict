import React from 'react'
import { jsPDF } from 'jspdf'
import {
  IconChevronDown,
  IconChevronRight,
  IconDownload,
  IconFileTypePdf,
  IconHistory,
  IconRefresh,
  IconSearch,
  IconShieldCheck,
  IconX
} from '@tabler/icons-react'
import toast from 'react-hot-toast'
import { useAuth } from '../../hooks/useAuth'
import { normalizeRole } from '../../navigation/navigationConfig'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import StatusBadge from '../../components/data/StatusBadge'
import Button from '../../components/ui/Button'
import { adminService } from '../../services/adminService'
import './AuditTrailEnhanced.css'

const CATEGORY_LABELS = {
  academic: 'Academic record',
  data_pipeline: 'Data pipeline',
  identity: 'User and access',
  support: 'Support',
  system: 'System'
}

const EMPTY_DRAFT = {
  search: '',
  actor: '',
  action: '',
  dataset_id: '',
  job_id: '',
  date_from: '',
  date_to: ''
}

function initialFilters() {
  const query = new URLSearchParams(window.location.search)
  return {
    ...EMPTY_DRAFT,
    category: '',
    severity: query.get('severity') || '',
    event_status: '',
    entity_type: '',
    days: 30
  }
}

function formatTimestamp(value) {
  if (!value) return 'Not recorded'
  const normalized = String(value).includes('T') ? value : `${String(value).replace(' ', 'T')}Z`
  const date = new Date(normalized)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString()
}

function roleLabel(role) {
  return String(role || 'Not recorded').replaceAll('_', ' ')
}

function entityLabel(entity = {}) {
  const type = entity.type ? entity.type.replaceAll('_', ' ') : 'No linked entity'
  const identity = entity.name || entity.id
  return identity ? `${type}: ${identity}` : type
}

function objectEntries(value) {
  return value && typeof value === 'object' ? Object.entries(value) : []
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export function AuditTrailEnhanced() {
  const { user } = useAuth()
  const portalRole = normalizeRole(user?.role) || 'admin'
  const [draft, setDraft] = React.useState(EMPTY_DRAFT)
  const [filters, setFilters] = React.useState(initialFilters)
  const [page, setPage] = React.useState(1)
  const [perPage, setPerPage] = React.useState(50)
  const [expanded, setExpanded] = React.useState(() => new Set())
  const [exporting, setExporting] = React.useState('')
  const previousHighCount = React.useRef(null)
  const [state, setState] = React.useState({
    loading: true,
    error: '',
    records: [],
    pagination: {},
    summary: {},
    visibility: {},
    generatedAt: null
  })

  const requestFilters = React.useMemo(() => ({
    ...filters,
    page,
    per_page: perPage
  }), [filters, page, perPage])

  const load = React.useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const response = await adminService.getAuditTrail(requestFilters)
      const data = response?.data || {}
      const highCount = Number(data.summary?.high_count || 0)
      if (quiet && previousHighCount.current !== null && highCount > previousHighCount.current) {
        toast.error(`${highCount - previousHighCount.current} new high-severity audit event(s) recorded`)
      }
      previousHighCount.current = highCount
      setState({
        loading: false,
        error: '',
        records: data.records || [],
        pagination: data.pagination || {},
        summary: data.summary || {},
        visibility: data.visibility || {},
        generatedAt: data.generated_at || null
      })
      return true
    } catch (error) {
      const message = error?.response?.data?.error?.message || 'Audit records could not be loaded from the backend.'
      setState((current) => ({ ...current, loading: false, error: message }))
      return false
    }
  }, [requestFilters])

  React.useEffect(() => { load() }, [load])
  React.useEffect(() => {
    const timer = window.setInterval(() => load({ quiet: true }), 30000)
    return () => window.clearInterval(timer)
  }, [load])

  const updateDraft = (key) => (event) => {
    setDraft((current) => ({ ...current, [key]: event.target.value }))
  }

  const updateFilter = (key, value) => {
    setPage(1)
    setFilters((current) => ({ ...current, [key]: value }))
  }

  const applyFilters = (event) => {
    event.preventDefault()
    setPage(1)
    setFilters((current) => ({ ...current, ...draft }))
  }

  const resetFilters = () => {
    setDraft(EMPTY_DRAFT)
    setFilters({ ...EMPTY_DRAFT, category: '', severity: '', event_status: '', entity_type: '', days: 30 })
    setPage(1)
  }

  const toggleExpanded = (id) => {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const exportParams = React.useMemo(() => {
    const { page: _page, per_page: _perPage, ...rest } = requestFilters
    return rest
  }, [requestFilters])

  const exportCsv = async () => {
    setExporting('csv')
    try {
      const result = await adminService.exportAuditTrailCsv(exportParams)
      downloadBlob(result.blob, result.filename)
      toast.success('Filtered audit CSV downloaded')
    } catch (error) {
      toast.error(error?.response?.data?.error?.message || 'Audit CSV could not be downloaded.')
    } finally {
      setExporting('')
    }
  }

  const exportPdf = async () => {
    setExporting('pdf')
    try {
      const response = await adminService.getAuditTrailExportData(exportParams)
      const data = response?.data || {}
      const records = data.records || []
      const document = new jsPDF({ unit: 'pt', format: 'a4' })
      const pageWidth = document.internal.pageSize.getWidth()
      const pageHeight = document.internal.pageSize.getHeight()
      const margin = 44
      let y = 48
      document.setFontSize(16)
      document.text('EduPredict Audit Report', margin, y)
      y += 20
      document.setFontSize(9)
      document.text(`Generated: ${formatTimestamp(data.generated_at)} | Records: ${records.length}`, margin, y)
      y += 16
      document.text(`Visibility: ${data.visibility?.label || 'Role-scoped records'}`, margin, y)
      y += 24

      records.forEach((record) => {
        const entity = record.entity || {}
        const lines = [
          `#${record.id} | ${formatTimestamp(record.timestamp)} | ${record.severity.toUpperCase()} | ${record.operation_status}`,
          `${record.action} | Actor: ${record.actor_name} <${record.actor_email}>`,
          `Entity: ${entityLabel(entity)}${entity.job_id ? ` | Job: ${entity.job_id}` : ''}`,
          record.description,
          objectEntries(record.changed_fields).length ? `Changes: ${JSON.stringify(record.changed_fields)}` : '',
          objectEntries(record.metadata).length ? `Metadata: ${JSON.stringify(record.metadata)}` : ''
        ].filter(Boolean)
        const wrapped = lines.flatMap((line) => document.splitTextToSize(line, pageWidth - (margin * 2)))
        const needed = (wrapped.length * 11) + 18
        if (y + needed > pageHeight - margin) {
          document.addPage()
          y = 48
        }
        document.setFontSize(9)
        wrapped.forEach((line, index) => {
          if (index === 0) document.setFont(undefined, 'bold')
          else document.setFont(undefined, 'normal')
          document.text(line, margin, y)
          y += 11
        })
        document.setDrawColor(220)
        document.line(margin, y + 3, pageWidth - margin, y + 3)
        y += 16
      })
      document.save('edupredict_audit_logs.pdf')
      toast.success('Filtered audit PDF downloaded')
    } catch (error) {
      toast.error(error?.response?.data?.error?.message || 'Audit PDF could not be generated.')
    } finally {
      setExporting('')
    }
  }

  const summary = state.summary || {}

  return (
    <PageLayout role={portalRole}>
      <PageHeader
        title="Audit Logs"
        description="Server-filtered, database-backed evidence for identity, academic, ingestion, MapReduce, training, prediction, support and security events."
        actions={(
          <div className="audit-page-actions">
            <Button type="button" variant="secondary" onClick={exportCsv} disabled={Boolean(exporting)}>
              <IconDownload size={17} /> {exporting === 'csv' ? 'Preparing CSV...' : 'Export CSV'}
            </Button>
            <Button type="button" variant="secondary" onClick={exportPdf} disabled={Boolean(exporting)}>
              <IconFileTypePdf size={17} /> {exporting === 'pdf' ? 'Preparing PDF...' : 'Export PDF'}
            </Button>
            <Button type="button" variant="secondary" onClick={async () => {
              if (await load()) toast.success('Audit records refreshed')
            }} disabled={state.loading}>
              <IconRefresh size={17} /> Refresh
            </Button>
          </div>
        )}
      />

      <div className="audit-scope-note" role="note">
        <IconShieldCheck size={18} />
        <span><strong>Visible scope:</strong> {state.visibility.label || 'Loading role scope...'}</span>
      </div>

      <div className="audit-summary" aria-label="Filtered audit summary">
        <article><span>Matching records</span><strong>{summary.total ?? '-'}</strong><small>All matching pages, not only this table page</small></article>
        <article className="is-high"><span>High severity</span><strong>{summary.high_count ?? '-'}</strong><small>Failed or denied events requiring review</small></article>
        <article className="is-medium"><span>Medium severity</span><strong>{summary.medium_count ?? '-'}</strong><small>Important account or governance changes</small></article>
        <article><span>Pipeline events</span><strong>{summary.pipeline_count ?? '-'}</strong><small>Ingestion, MapReduce, training and prediction</small></article>
      </div>

      <SectionCard title="Advanced server-side filters">
        <form className="audit-filters" onSubmit={applyFilters}>
          <label className="audit-filters__search">
            <span>Keyword in actor, action, entity or metadata</span>
            <div><IconSearch size={17} /><input value={draft.search} onChange={updateDraft('search')} placeholder="e.g. training failed or student email" /></div>
          </label>
          <label><span>Actor</span><input value={draft.actor} onChange={updateDraft('actor')} placeholder="Name, email or role" /></label>
          <label><span>Action</span><input value={draft.action} onChange={updateDraft('action')} placeholder="e.g. Dataset Validated" /></label>
          <label><span>Dataset ID</span><input inputMode="numeric" value={draft.dataset_id} onChange={updateDraft('dataset_id')} placeholder="e.g. 2" /></label>
          <label><span>Job ID</span><input value={draft.job_id} onChange={updateDraft('job_id')} placeholder="Ingestion, MR or training job" /></label>
          <label>
            <span>Category</span>
            <select value={filters.category} onChange={(event) => updateFilter('category', event.target.value)}>
              <option value="">All categories</option>
              <option value="identity">User and access</option>
              <option value="academic">Academic records</option>
              <option value="data_pipeline">Data pipeline</option>
              <option value="support">Support</option>
              <option value="system">System</option>
            </select>
          </label>
          <label>
            <span>Severity</span>
            <select value={filters.severity} onChange={(event) => updateFilter('severity', event.target.value)}>
              <option value="">All severities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </label>
          <label>
            <span>Operation status</span>
            <select value={filters.event_status} onChange={(event) => updateFilter('event_status', event.target.value)}>
              <option value="">All statuses</option>
              <option value="queued">Queued</option>
              <option value="running">Running</option>
              <option value="completed">Completed</option>
              <option value="failed">Failed</option>
              <option value="denied">Denied</option>
              <option value="recorded">Recorded</option>
            </select>
          </label>
          <label>
            <span>Quick range</span>
            <select value={filters.days} onChange={(event) => updateFilter('days', Number(event.target.value))}>
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
              <option value={0}>All recorded time</option>
            </select>
          </label>
          <label><span>From date</span><input type="date" value={draft.date_from} onChange={updateDraft('date_from')} /></label>
          <label><span>To date</span><input type="date" value={draft.date_to} onChange={updateDraft('date_to')} /></label>
          <label className="audit-filters__rows-per-page">
            <span>Rows per page</span>
            <select value={perPage} onChange={(event) => { setPerPage(Number(event.target.value)); setPage(1) }}>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </label>
          <div className="audit-filter-actions">
            <Button type="submit"><IconSearch size={17} /> Apply filters</Button>
            <Button type="button" variant="secondary" onClick={resetFilters}><IconX size={17} /> Reset</Button>
          </div>
        </form>
        <p className="audit-refresh-note">Filters run against the backend database. Controlled refresh occurs every 30 seconds. Last snapshot: {formatTimestamp(state.generatedAt)}</p>
      </SectionCard>

      <SectionCard title="Persisted activity trail" actions={<span className="audit-immutable-note"><IconHistory size={16} /> Read-only evidence</span>}>
        {state.error && <div className="audit-error" role="alert"><span>{state.error}</span><Button type="button" variant="secondary" size="sm" onClick={() => load()}>Retry</Button></div>}
        {state.loading && <div className="audit-empty" role="status">Loading real audit records...</div>}
        {!state.loading && !state.error && state.records.length === 0 && <div className="audit-empty">No persisted audit record matches these filters.</div>}
        {!state.loading && state.records.length > 0 && (
          <div className="audit-table-wrap">
            <table className="audit-table">
              <thead><tr><th aria-label="Expand details" /><th>Event and actor</th><th>Category</th><th>Action and affected entity</th><th>Severity / status</th><th>Timestamp</th></tr></thead>
              <tbody>
                {state.records.map((record) => {
                  const isExpanded = expanded.has(record.id)
                  const entity = record.entity || {}
                  return (
                    <React.Fragment key={record.id}>
                      <tr>
                        <td><button type="button" className="audit-expand" aria-expanded={isExpanded} aria-label={`${isExpanded ? 'Hide' : 'Show'} metadata for event ${record.id}`} onClick={() => toggleExpanded(record.id)}>{isExpanded ? <IconChevronDown size={17} /> : <IconChevronRight size={17} />}</button></td>
                        <td><strong>#{record.id} - {record.actor_name}</strong><small>{record.actor_email}</small><small>{roleLabel(record.actor_role)}</small></td>
                        <td><span className={`audit-category audit-category--${record.category}`}>{CATEGORY_LABELS[record.category] || 'System'}</span></td>
                        <td><strong>{record.action}</strong><small>{entityLabel(entity)}</small>{entity.job_id && <small>Job: {entity.job_id}</small>}<p>{record.description}</p></td>
                        <td><span className={`audit-severity audit-severity--${record.severity}`}>{record.severity}</span><StatusBadge status={record.operation_status} /><small>Audit row: persisted</small></td>
                        <td>{formatTimestamp(record.timestamp)}</td>
                      </tr>
                      {isExpanded && (
                        <tr className="audit-detail-row">
                          <td colSpan={6}>
                            <div className="audit-detail-grid">
                              <section><h3>Request evidence</h3><dl><dt>IP address</dt><dd>{record.ip_address || 'Restricted or not recorded'}</dd><dt>Device / client</dt><dd>{record.device_info || 'Restricted or not recorded'}</dd></dl></section>
                              <section><h3>Affected entity</h3><dl><dt>Type</dt><dd>{entity.type || 'Not recorded'}</dd><dt>ID</dt><dd>{entity.id || 'Not recorded'}</dd><dt>Name</dt><dd>{entity.name || 'Not recorded'}</dd><dt>Job ID</dt><dd>{entity.job_id || 'Not recorded'}</dd></dl></section>
                              <section><h3>Fields changed</h3>{objectEntries(record.changed_fields).length ? <dl>{objectEntries(record.changed_fields).map(([field, change]) => <React.Fragment key={field}><dt>{field.replaceAll('_', ' ')}</dt><dd>{String(change?.old ?? 'Not recorded')} -&gt; {String(change?.new ?? 'Not recorded')}</dd></React.Fragment>)}</dl> : <p>No field-level change was recorded for this event.</p>}</section>
                              <section><h3>Operation metadata</h3>{objectEntries(record.metadata).length ? <dl>{objectEntries(record.metadata).map(([key, value]) => <React.Fragment key={key}><dt>{key.replaceAll('_', ' ')}</dt><dd>{typeof value === 'object' ? JSON.stringify(value) : String(value ?? 'Not recorded')}</dd></React.Fragment>)}</dl> : <p>No additional operation parameters were recorded.</p>}</section>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {!state.loading && !state.error && state.pagination.pages > 1 && (
          <div className="audit-pagination" aria-label="Audit pages">
            <Button type="button" variant="secondary" size="sm" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>Previous</Button>
            <span>Page {state.pagination.page} of {state.pagination.pages} - {state.pagination.total} records</span>
            <Button type="button" variant="secondary" size="sm" onClick={() => setPage((current) => Math.min(state.pagination.pages, current + 1))} disabled={page >= state.pagination.pages}>Next</Button>
          </div>
        )}
        <p className="audit-evidence-note">Operation status is recorded by the originating workflow. Audit row persisted means the evidence row itself was saved; it does not turn a failed operation into a success.</p>
      </SectionCard>
    </PageLayout>
  )
}

export default AuditTrailEnhanced

