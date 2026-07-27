import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import FormGroup from '../../components/forms/FormGroup'
import FormLabel from '../../components/forms/FormLabel'
import Textarea from '../../components/ui/Textarea'
import Input from '../../components/ui/Input'
import Select from '../../components/ui/Select'
import Button from '../../components/ui/Button'
import showToast from '../../components/ui/Toast'
import supportService from '../../services/supportService'

function cleanError(error, fallback) {
  return error?.response?.data?.error?.message || error?.response?.data?.message || error?.message || fallback
}

function formatDate(value) {
  if (!value) return 'Not recorded'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString()
}

export function SupportFeedback() {
  const [form, setForm] = React.useState({ subject: '', description: '', priority: 'normal' })
  const [requests, setRequests] = React.useState([])
  const [loading, setLoading] = React.useState(true)
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState('')

  const loadRequests = React.useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setRequests(await supportService.listRequests())
    } catch (requestError) {
      setError(cleanError(requestError, 'Support request history could not be loaded.'))
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => { loadRequests() }, [loadRequests])

  const handleSend = async (event) => {
    event.preventDefault()
    setSaving(true)
    try {
      const response = await supportService.createRequest(form)
      const ticket = response?.data
      setForm({ subject: '', description: '', priority: 'normal' })
      await loadRequests()
      showToast.success(`Support request ${ticket?.ticket_key || ''} saved successfully.`.trim())
    } catch (requestError) {
      showToast.error(cleanError(requestError, 'The support request could not be submitted.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <PageLayout role="student">
      <PageHeader
        title="Support & Feedback"
        description="Create a real support request. Your ticket and its status are saved in the EduPredict database."
      />

      <div className="dashboard-grid dashboard-grid--two">
        <SectionCard title="Create support request">
          <form onSubmit={handleSend} style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            <FormGroup>
              <FormLabel htmlFor="support-subject" required>Subject</FormLabel>
              <Input id="support-subject" minLength={3} maxLength={255} placeholder="For example: Attendance record question" value={form.subject} onChange={(event) => setForm((current) => ({ ...current, subject: event.target.value }))} required />
            </FormGroup>
            <FormGroup>
              <FormLabel htmlFor="support-priority">Priority</FormLabel>
              <Select id="support-priority" value={form.priority} onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value }))}>
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
              </Select>
            </FormGroup>
            <FormGroup>
              <FormLabel htmlFor="support-description" required>Description</FormLabel>
              <Textarea id="support-description" minLength={10} maxLength={5000} rows={7} placeholder="Explain what happened and what help you need." value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} required />
            </FormGroup>
            <Button type="submit" disabled={saving}>{saving ? 'Submitting…' : 'Submit request'}</Button>
          </form>
        </SectionCard>

        <SectionCard title="My support history">
          {loading ? <div role="status">Loading saved requests…</div> : error ? (
            <div role="alert"><p>{error}</p><Button type="button" size="sm" onClick={loadRequests}>Retry</Button></div>
          ) : requests.length === 0 ? (
            <p>No support requests have been recorded for your account.</p>
          ) : (
            <div style={{ display: 'grid', gap: '12px' }}>
              {requests.map((ticket) => (
                <article key={ticket.id} style={{ border: '1px solid var(--border-color, #d8dee8)', borderRadius: '10px', padding: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                    <strong>{ticket.subject}</strong>
                    <span>{ticket.ticket_key}</span>
                  </div>
                  <p style={{ margin: '8px 0', whiteSpace: 'pre-wrap' }}>{ticket.description}</p>
                  <small>Status: {ticket.status} · Priority: {ticket.priority} · Created: {formatDate(ticket.created_at)}</small>
                </article>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </PageLayout>
  )
}

export default SupportFeedback
