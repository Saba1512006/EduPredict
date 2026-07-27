import React, { useState } from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import FormGroup from '../../components/forms/FormGroup'
import FormLabel from '../../components/forms/FormLabel'
import Select from '../../components/ui/Select'
import Button from '../../components/ui/Button'
import StatusBadge from '../../components/data/StatusBadge'
import showToast from '../../components/ui/Toast'

export function DocumentRequests() {
  const [requests, setRequests] = useState([
    { id: 'REQ-101', type: 'Official Transcript', date: '2026-07-01', status: 'Cleared' },
    { id: 'REQ-102', type: 'Bonafide Student Certificate', date: '2026-07-09', status: 'Pending' }
  ])

  const [docType, setDocType] = useState('Official Transcript')

  const handleRequestSubmit = (e) => {
    e.preventDefault()
    const newReq = {
      id: `REQ-${Date.now().toString().slice(-3)}`,
      type: docType,
      date: new Date().toISOString().split('T')[0],
      status: 'Pending'
    }
    setRequests(prev => [newReq, ...prev])
    showToast.success(`Document request for "${docType}" created successfully.`)
  }

  return (
    <PageLayout role="student">
      <PageHeader 
        title="Document Issuance Requests" 
        description="Request registrar transcripts, enrollment bonafide certificates, and check processing clearance logs."
      />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '24px', alignItems: 'flex-start' }}>
        {/* Request Form */}
        <SectionCard title="Submit Document Request">
          <form onSubmit={handleRequestSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <FormGroup style={{ marginBottom: 0 }}>
              <FormLabel>Document Type</FormLabel>
              <Select value={docType} onChange={e => setDocType(e.target.value)}>
                <option value="Official Transcript">Official Transcript</option>
                <option value="Bonafide Student Certificate">Bonafide Student Certificate</option>
                <option value="Clearance Certificate">Clearance Certificate</option>
              </Select>
            </FormGroup>

            <Button type="submit">
              Submit Request
            </Button>
          </form>
        </SectionCard>

        {/* Requests Registry */}
        <SectionCard title="Submitted Request Registry">
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-base)' }}>
              <thead>
                <tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', backgroundColor: 'var(--bg-hover)' }}>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Request ID</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Document Type</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Request Date</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                    <td style={{ padding: '12px 16px', fontWeight: '700', color: 'var(--text-muted)' }}>{r.id}</td>
                    <td style={{ padding: '12px 16px', fontWeight: '700', color: 'var(--text-primary)' }}>{r.type}</td>
                    <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{r.date}</td>
                    <td style={{ padding: '12px 16px' }}><StatusBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    </PageLayout>
  )
}

export default DocumentRequests
