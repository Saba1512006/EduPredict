import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import BarChart from '../../components/charts/BarChart'
import KPICard from '../../components/data/KPICard'

export function EvaluationResults() {
  const evaluationScores = [
    { metric: 'Preparation', score: 4.8 },
    { metric: 'Clarity', score: 4.7 },
    { metric: 'Responsiveness', score: 4.9 },
    { metric: 'Grading Fair', score: 4.6 }
  ]

  const evalSeries = [
    { key: 'score', color: 'var(--primary)', name: 'Instructor rating (out of 5.0)' }
  ]

  return (
    <PageLayout role="teacher">
      <PageHeader 
        title="Instructor Evaluations" 
        description="Review student feedback metrics and core teaching indicators."
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        <KPICard label="Overall Evaluation Score" value="4.75 / 5.00" trend="Top 5% in CSE" trendUp color="var(--primary)" />
        <KPICard label="Course Preparedness" value="96.2%" trend="Stable" trendUp />
        <KPICard label="Timely Grade Returns" value="4.80 / 5.00" trend="0.12 higher" trendUp color="var(--role-teacher)" />
        <KPICard label="Advising Availability" value="98%" trend="Active office hours" trendUp color="var(--role-student)" />
      </div>

      <SectionCard title="Performance Indicators Breakdown">
        <BarChart data={evaluationScores} xKey="metric" series={evalSeries} />
      </SectionCard>
    </PageLayout>
  )
}

export default EvaluationResults
