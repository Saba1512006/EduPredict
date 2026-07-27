import React, { useState } from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import StatusBadge from '../../components/data/StatusBadge'
import Button from '../../components/ui/Button'
import showToast from '../../components/ui/Toast'

export function LeaveExcuseReview() {
  const [requests, setRequests] = useState([
    { id: 1, studentId: 'ST1002', name: 'Bilal Hassan', date: '2026-07-08', reason: 'Medical Checkup', doc: 'medical_cert.pdf', status: 'Pending' },
    { id: 2, studentId: 'ST1004', name: 'Hamza Khan', date: '2026-07-05', reason: 'Family Emergency', doc: 'flight_ticket.pdf', status: 'Approved' }
  ])

  const handleDecision = (id, status) => {
    setRequests(prev => prev.map(r => r.id === id ? { ...r, status } : r))
    showToast.success(`Student leave request ${id} ${status.toLowerCase()} successfully.`)
  }

  return (
    <PageLayout role="teacher">
      <PageHeader 
        title="Leave Excuse Review desk" 
        description="Verify uploaded student medical logs or travel excuse notes and log term attendance waivers."
      />

      <SectionCard title="Submitted Leave Requests">
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-base)' }}>
            <thead>
              <tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', backgroundColor: 'var(--bg-hover)' }}>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Student ID</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Student Name</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Absent Date</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Reason</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Attached Note</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Status</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                  <td style={{ padding: '12px 16px', fontWeight: '600' }}>{r.studentId}</td>
                  <td style={{ padding: '12px 16px', fontWeight: '700' }}>{r.name}</td>
                  <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{r.date}</td>
                  <td style={{ padding: '12px 16px' }}>{r.reason}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <a href="#" onClick={(e) => { e.preventDefault(); showToast.info(`Downloading file: ${r.doc}`); }} style={{ color: 'var(--primary)', fontWeight: '600' }}>
                      {r.doc}
                    </a>
                  </td>
                  <td style={{ padding: '12px 16px' }}><StatusBadge status={r.status} /></td>
                  <td style={{ padding: '12px 16px' }}>
                    {r.status === 'Pending' ? (
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <Button variant="primary" size="sm" onClick={() => handleDecision(r.id, 'Approved')}>
                          Approve
                        </Button>
                        <Button variant="danger" size="sm" onClick={() => handleDecision(r.id, 'Rejected')}>
                          Reject
                        </Button>
                      </div>
                    ) : (
                      <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>No Action Required</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </PageLayout>
  )
}

export default LeaveExcuseReview
