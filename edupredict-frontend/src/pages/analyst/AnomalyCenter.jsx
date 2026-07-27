import React, { useState } from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import StatusBadge from '../../components/data/StatusBadge'
import Button from '../../components/ui/Button'
import showToast from '../../components/ui/Toast'

export function AnomalyCenter() {
  const [anomalies, setAnomalies] = useState([
    { id: 'AN-201', type: 'Discrepancy', student: 'Samiullah Khan (ST1024)', desc: 'High GPA (3.9) but low study index (2 hrs/wk)', severity: 'Medium', status: 'Open' },
    { id: 'AN-202', type: 'Spike logins', student: 'Ali Raza (ST1038)', desc: '1000 clicks in 2 minutes from single node.', severity: 'High', status: 'Open' }
  ])

  const handleResolve = (id) => {
    setAnomalies(prev => prev.map(a => a.id === id ? { ...a, status: 'Resolved' } : a))
    showToast.success(`Anomaly ${id} resolved and archived.`)
  }

  return (
    <PageLayout role="analyst">
      <PageHeader 
        title="Anomaly Center" 
        description="Verify behavioral outliers, flags, and data sync issues detected by NameNode validation filters."
      />

      <SectionCard title="Active Anomaly Flags Registry">
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-base)' }}>
            <thead>
              <tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', backgroundColor: 'var(--bg-hover)' }}>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Anomaly ID</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Type</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Student context</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Telemetry description</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Severity</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Status</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {anomalies.map((anom) => (
                <tr key={anom.id} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                  <td style={{ padding: '12px 16px', fontWeight: '700', color: 'var(--text-muted)' }}>{anom.id}</td>
                  <td style={{ padding: '12px 16px', fontWeight: '700', color: 'var(--primary)' }}>{anom.type}</td>
                  <td style={{ padding: '12px 16px', fontWeight: '600' }}>{anom.student}</td>
                  <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{anom.desc}</td>
                  <td style={{ padding: '12px 16px' }}><StatusBadge status={anom.severity} /></td>
                  <td style={{ padding: '12px 16px' }}><StatusBadge status={anom.status} /></td>
                  <td style={{ padding: '12px 16px' }}>
                    {anom.status === 'Open' ? (
                      <Button variant="primary" size="sm" onClick={() => handleResolve(anom.id)}>
                        Resolve & Mute
                      </Button>
                    ) : (
                      <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>Archived</span>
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

export default AnomalyCenter
