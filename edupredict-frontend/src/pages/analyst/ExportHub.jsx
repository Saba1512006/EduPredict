import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import Button from '../../components/ui/Button'
import showToast from '../../components/ui/Toast'

export function ExportHub() {
  const backups = [
    { name: 'demographics_backup_2026.csv', size: '2.4 MB', date: '2026-07-10' },
    { name: 'random_forest_weights.bin', size: '1.8 MB', date: '2026-07-09' }
  ]

  return (
    <PageLayout role="analyst">
      <PageHeader 
        title="Backup & Export Hub" 
        description="Verify active cluster backup schedules and download system data snapshots."
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '24px' }}>
        {backups.map((b, idx) => (
          <SectionCard 
            key={idx} 
            title={b.name}
            actions={
              <Button size="sm" onClick={() => showToast.success(`Downloading backup snapshot: ${b.name}`)}>
                Download Snapshot
              </Button>
            }
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: 'var(--fs-base)' }}>
              <div><strong>Backup File size:</strong> {b.size}</div>
              <div><strong>Generated Date:</strong> {b.date}</div>
            </div>
          </SectionCard>
        ))}
      </div>
    </PageLayout>
  )
}

export default ExportHub
