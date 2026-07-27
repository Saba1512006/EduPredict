import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import Button from '../../components/ui/Button'
import Select from '../../components/ui/Select'
import showToast from '../../components/ui/Toast'
import supportService from '../../services/supportService'

function cleanError(error, fallback) {
  return error?.response?.data?.error?.message || error?.response?.data?.message || error?.message || fallback
}

function formatDate(value) {
  if (!value) return 'Not recorded'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

function label(value) {
  return String(value || 'not recorded').replaceAll('_', ' ')
}

export function SupportInbox() {
  const [tickets, setTickets] = React.useState([])
  const [draftStatus, setDraftStatus] = React.useState({})
  const [loading, setLoading] = React.useState(true)
  const [savingId, setSavingId] = React.useState(null)
  const [error, setError] = React.useState('')

  const load = React.useCallback(async ({ notify = false } = {}) => {
    setLoading(true)
    setError('')
    try {
      const rows = await supportService.listRequests()
      setTickets(rows)
      setDraftStatus(Object.fromEntries(rows.map((ticket) => [ticket.id, ticket.status])))
      if (notify) showToast.success('Support inbox refreshed from the backend successfully.')
    } catch (requestError) {
      setError(cleanError(requestError, 'Support requests could not be loaded.'))
      if (notify) showToast.error(cleanError(requestError, 'Support inbox refresh failed.'))
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => { load() }, [load])

  const saveStatus = async (ticket) => {
    setSavingId(ticket.id)
    try {
      const response = await supportService.updateRequestStatus(ticket.id, draftStatus[ticket.id])
      showToast.success(response?.message || `${ticket.ticket_key} updated successfully.`)
      await load()
    } catch (requestError) {
      showToast.error(cleanError(requestError, 'Ticket status could not be updated.'))
    } finally {
      setSavingId(null)
    }
  }

  const openCount = tickets.filter((ticket) => ticket.status !== 'resolved').length

  return (
    <PageLayout role="admin">
      <PageHeader
        title="Student Support Inbox"
        description="Real support requests submitted from student accounts. Review each request and record its progress in the database."
        actions={<Button type="button" variant="secondary" onClick={() => load({ notify: true })} disabled={loading}>Refresh inbox</Button>}
      />

      <div className="directory-summary" aria-label="Support ticket totals">
        <div><strong>{tickets.length}</strong><span>Total requests</span></div>
        <div><strong>{openCount}</strong><span>Needs attention</span></div>
        <div><strong>{tickets.length - openCount}</strong><span>Resolved</span></div>
      </div>

      <SectionCard title={`Support requests (${tickets.length})`}>
        {loading ? <div role="status">Loading support requests…</div> : error ? (
          <div role="alert"><p>{error}</p><Button type="button" size="sm" onClick={load}>Retry</Button></div>
        ) : tickets.length === 0 ? (
          <p>No student support request has been recorded yet.</p>
        ) : (
          <div style={{ display: 'grid', gap: '14px' }}>
            {tickets.map((ticket) => (
              <article key={ticket.id} style={{ border: '1px solid var(--border-color, #d8dee8)', borderRadius: '12px', padding: '16px', background: 'var(--bg-surface)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '14px', flexWrap: 'wrap' }}>
                  <div>
                    <strong>{ticket.subject}</strong>
                    <div style={{ marginTop: '4px', color: 'var(--text-muted)' }}>
                      {ticket.ticket_key} · {ticket.opened_by?.name || 'Unknown user'} · {ticket.opened_by?.email || 'Email unavailable'}
                    </div>
                  </div>
                  <div style={{ textTransform: 'capitalize' }}>{label(ticket.priority)} priority</div>
                </div>
                <p style={{ margin: '12px 0', whiteSpace: 'pre-wrap' }}>{ticket.description}</p>
                <small>Submitted: {formatDate(ticket.created_at)}</small>
                <div style={{ display: 'flex', alignItems: 'end', gap: '10px', flexWrap: 'wrap', marginTop: '14px' }}>
                  <label style={{ display: 'grid', gap: '5px' }}>
                    <span>Status</span>
                    <Select value={draftStatus[ticket.id] || ticket.status} onChange={(event) => setDraftStatus((current) => ({ ...current, [ticket.id]: event.target.value }))}>
                      <option value="open">Open</option>
                      <option value="in_progress">In progress</option>
                      <option value="resolved">Resolved</option>
                    </Select>
                  </label>
                  <Button type="button" size="sm" onClick={() => saveStatus(ticket)} disabled={savingId === ticket.id || draftStatus[ticket.id] === ticket.status}>
                    {savingId === ticket.id ? 'Saving…' : 'Save status'}
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </SectionCard>
    </PageLayout>
  )
}

export default SupportInbox
