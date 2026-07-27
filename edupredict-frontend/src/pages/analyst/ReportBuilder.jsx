import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import DataExportButton from '../../components/data/DataExportButton'

export function ReportBuilder() {
  const data = [
    { metric: 'HDFS Node 1 Block Sync', status: 'Healthy', latency: '12ms' }
  ]

  const headers = {
    metric: 'Analytics Component',
    status: 'Operational Status',
    latency: 'Inference Latency'
  }

  return (
    <PageLayout role="analyst">
      <div id="analyst-report-view">
        <PageHeader 
          title="Analyst Report Builder" 
          description="Compile NameNode cluster telemetry reports and export values."
          actions={
            <DataExportButton 
              data={data} 
              headers={headers} 
              elementId="analyst-report-view" 
              filename="analyst_block_report" 
            />
          }
        />

        <SectionCard title="Component Load Summary">
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-base)' }}>
              <thead>
                <tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', backgroundColor: 'var(--bg-hover)' }}>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Component</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Status</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Latency</th>
                </tr>
              </thead>
              <tbody>
                {data.map((row, idx) => (
                  <tr key={idx} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                    <td style={{ padding: '12px 16px', fontWeight: '750' }}>{row.metric}</td>
                    <td style={{ padding: '12px 16px', color: 'var(--primary)', fontWeight: '600' }}>{row.status}</td>
                    <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{row.latency}</td>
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

export default ReportBuilder
