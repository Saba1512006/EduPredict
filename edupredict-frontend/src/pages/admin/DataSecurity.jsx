import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import StatusBadge from '../../components/data/StatusBadge'

export function DataSecurity() {
  const securityLogs = [
    { time: '2026-07-10 03:12', user: 'admin@edupredict.com', event: 'Key Rotated', ip: '192.168.1.50', status: 'Success' },
    { time: '2026-07-10 02:44', user: 'analyst@edupredict.com', event: 'HDFS Ingestion Decrypt', ip: '10.0.4.12', status: 'Success' },
    { time: '2026-07-09 23:10', user: 'guest_user', event: 'API Blocked Access Rate-Limit', ip: '198.51.100.4', status: 'Failed' }
  ]

  return (
    <PageLayout role="admin">
      <PageHeader 
        title="Data Security & Access Center" 
        description="Monitor system authentication tokens, HDFS block encryption protocols, and rate-limit triggers."
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '24px', marginBottom: '24px' }}>
        {/* SSL Status */}
        <SectionCard title="SSL & Cryptography Protocols">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: 'var(--fs-base)' }}>
            <div><strong>HDFS Encryption Zone:</strong> <span style={{ color: 'var(--primary)', fontWeight: '700' }}>AES-256 Enabled</span></div>
            <div><strong>SSL/TLS API Certificate:</strong> <span style={{ color: 'var(--primary)', fontWeight: '700' }}>Valid (Expires in 280 days)</span></div>
            <div><strong>OAuth2 Token Session Duration:</strong> <span style={{ color: 'var(--role-teacher)', fontWeight: '700' }}>30 Minutes</span></div>
            <div><strong>IP Restrictions Gate:</strong> <span style={{ color: 'var(--role-student)', fontWeight: '700' }}>Subnet White-listing Active</span></div>
          </div>
        </SectionCard>

        {/* Security Audit log */}
        <SectionCard title="Recent Authentication Event Logs">
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-base)' }}>
              <thead>
                <tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', backgroundColor: 'var(--bg-hover)' }}>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Timestamp</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Operator</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Event Action</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {securityLogs.map((log, idx) => (
                  <tr key={idx} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                    <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{log.time}</td>
                    <td style={{ padding: '12px 16px', fontWeight: '600' }}>{log.user}</td>
                    <td style={{ padding: '12px 16px' }}>{log.event}</td>
                    <td style={{ padding: '12px 16px' }}><StatusBadge status={log.status} /></td>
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

export default DataSecurity
