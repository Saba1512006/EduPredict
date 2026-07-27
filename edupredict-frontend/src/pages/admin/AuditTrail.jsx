import React from 'react'
import { IconHistory, IconRefresh, IconSearch, IconShieldCheck } from '@tabler/icons-react'
import toast from 'react-hot-toast'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import StatusBadge from '../../components/data/StatusBadge'
import Button from '../../components/ui/Button'
import { adminService } from '../../services/adminService'
import './AuditTrail.css'

const CATEGORY_LABELS = {
  academic: 'Academic record',
  data_pipeline: 'Data pipeline',
  identity: 'User & access',
  support: 'Support',
  system: 'System'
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

export function AuditTrail() {
  const [draftSearch, setDraftSearch] = React.useState('')
  const [filters, setFilters] = React.useState({ search: '', category: '', days: 30 })
  const [page, setPage] = React.useState(1)
  const [state, setState] = React.useState({ loading: true, error: '', records: [], pagination: {}, generatedAt: null })

  const load = React.useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const response = await adminService.getAuditTrail({ ...filters, page, per_page: 25 })
      const data = response?.data || {}
      setState({
        loading: false,
        error: '',
        records: data.records || [],
        pagination: data.pagination || {},
        generatedAt: data.generated_at || null
      })
      return true
    } catch (error) {
      const message = error?.response?.data?.error?.message || 'Audit records could not be loaded from the backend.'
      setState((current) => ({ ...current, loading: false, error: message }))
      return false
    }
  }, [filters, page])

  React.useEffect(() => { load() }, [load])
  React.useEffect(() => {
    const timer = window.setInterval(() => load({ quiet: true }), 30000)
    return () => window.clearInterval(timer)
  }, [load])

  const applySearch = (event) => {
    event.preventDefault()
    setPage(1)
    setFilters((current) => ({ ...current, search: draftSearch.trim() }))
  }

  const updateFilter = (key, value) => {
    setPage(1)
    setFilters((current) => ({ ...current, [key]: value }))
  }

  const identityEvents = state.records.filter((record) => record.category === 'identity').length
  const academicEvents = state.records.filter((record) => record.category === 'academic').length
  const latest = state.records[0]?.timestamp

  return (
    <PageLayout role="admin">
      <PageHeader
        title="Audit Logs"
        description="Real database-backed activity history for account, academic, pipeline, support and system changes."
        actions={<Button type="button" variant="secondary" onClick={async () => { if (await load()) toast.success('Audit records refreshed') }} disabled={state.loading}><IconRefresh size={17} /> Refresh</Button>}
      />

      <div className="audit-summary" aria-label="Audit summary">
        <article><span>Matching records</span><strong>{state.pagination.total ?? '—'}</strong><small>All pages for the selected filters</small></article>
        <article><span>User & access</span><strong>{identityEvents}</strong><small>Visible on this page</small></article>
        <article><span>Academic actions</span><strong>{academicEvents}</strong><small>Visible on this page</small></article>
        <article><span>Latest event</span><strong className="audit-summary__date">{formatTimestamp(latest)}</strong><small>Latest matching persisted record</small></article>
      </div>

      <SectionCard title="Search and filter recorded activity">
        <form className="audit-filters" onSubmit={applySearch}>
          <label className="audit-filters__search">
            <span>Actor, action or details</span>
            <div><IconSearch size={17} /><input value={draftSearch} onChange={(event) => setDraftSearch(event.target.value)} placeholder="e.g. Deactivate User or student email" /></div>
          </label>
          <label>
            <span>Activity type</span>
            <select value={filters.category} onChange={(event) => updateFilter('category', event.target.value)}>
              <option value="">All activity</option>
              <option value="identity">User & access</option>
              <option value="academic">Academic records</option>
              <option value="data_pipeline">Data pipeline</option>
              <option value="support">Support</option>
              <option value="system">System</option>
            </select>
          </label>
          <label>
            <span>Time range</span>
            <select value={filters.days} onChange={(event) => updateFilter('days', Number(event.target.value))}>
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
              <option value={0}>All recorded time</option>
            </select>
          </label>
          <Button type="submit"><IconSearch size={17} /> Search</Button>
        </form>
        <p className="audit-refresh-note">Controlled refresh: every 30 seconds while this page is open. Last backend snapshot: {formatTimestamp(state.generatedAt)}</p>
      </SectionCard>

      <SectionCard title="Persisted activity trail" actions={<span className="audit-immutable-note"><IconShieldCheck size={16} /> Read-only evidence</span>}>
        {state.error && <div className="audit-error" role="alert"><span>{state.error}</span><Button type="button" variant="secondary" size="sm" onClick={() => load()}>Retry</Button></div>}
        {state.loading && <div className="audit-empty" role="status">Loading real audit records…</div>}
        {!state.loading && !state.error && state.records.length === 0 && <div className="audit-empty">No persisted audit record matches these filters.</div>}
        {!state.loading && state.records.length > 0 && (
          <div className="audit-table-wrap">
            <table className="audit-table">
              <thead><tr><th>Event</th><th>Actor</th><th>Category</th><th>Action and affected record</th><th>Timestamp</th><th>Audit status</th></tr></thead>
              <tbody>
                {state.records.map((record) => (
                  <tr key={record.id}>
                    <td data-label="Event"><strong>#{record.id}</strong></td>
                    <td data-label="Actor"><strong>{record.actor_name}</strong><small>{record.actor_email}</small><small>{roleLabel(record.actor_role)}</small></td>
                    <td data-label="Category"><span className={`audit-category audit-category--${record.category}`}>{CATEGORY_LABELS[record.category] || 'System'}</span></td>
                    <td data-label="Action"><strong>{record.action}</strong><p>{record.description}</p></td>
                    <td data-label="Timestamp">{formatTimestamp(record.timestamp)}</td>
                    <td data-label="Audit status"><StatusBadge status={record.record_status} /><small>Saved in audit table</small></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!state.loading && !state.error && state.pagination.pages > 1 && (
          <div className="audit-pagination" aria-label="Audit pages">
            <Button type="button" variant="secondary" size="sm" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>Previous</Button>
            <span>Page {state.pagination.page} of {state.pagination.pages} · {state.pagination.total} records</span>
            <Button type="button" variant="secondary" size="sm" onClick={() => setPage((current) => Math.min(state.pagination.pages, current + 1))} disabled={page >= state.pagination.pages}>Next</Button>
          </div>
        )}
        <p className="audit-evidence-note">“Recorded” means the event itself was successfully persisted in the database audit trail. The page does not invent an operation result that was not stored by the originating workflow.</p>
      </SectionCard>
    </PageLayout>
  )
}

export default AuditTrail
