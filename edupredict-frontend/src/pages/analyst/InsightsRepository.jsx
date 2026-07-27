import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'

export function InsightsRepository() {
  const savedQueries = [
    { title: 'GPA & Study Hours Correlation study', author: 'Marcus Vance', date: '2026-07-02' },
    { title: 'LMS Logins Dropouts Regression hypothesis', author: 'Elena Rostova', date: '2026-07-08' }
  ]

  return (
    <PageLayout role="analyst">
      <PageHeader 
        title="Hypothesis & Insights Repository" 
        description="Verify saved exploration queries list and examine published student retention reports."
      />

      <SectionCard title="Saved Query Telemetries">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {savedQueries.map((q, idx) => (
            <div 
              key={idx}
              style={{
                padding: '16px',
                backgroundColor: 'var(--bg-hover)',
                border: 'var(--border-width) solid var(--border-color)',
                borderRadius: 'var(--card-radius)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <div>
                <h4 style={{ margin: 0, fontSize: 'var(--fs-base)', color: 'var(--text-primary)' }}>{q.title}</h4>
                <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>Created by: {q.author}</span>
              </div>
              <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{q.date}</span>
            </div>
          ))}
        </div>
      </SectionCard>
    </PageLayout>
  )
}

export default InsightsRepository
