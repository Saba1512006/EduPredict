import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import BarChart from '../../components/charts/BarChart'
import PieChart from '../../components/charts/PieChart'

export function PopulationAnalytics() {
  const gpaData = [
    { name: 'Computer Science', gpa: 3.12 },
    { name: 'Software Eng.', gpa: 3.42 },
    { name: 'Info Tech.', gpa: 2.85 },
    { name: 'Data Science', gpa: 3.24 }
  ]

  const gpaSeries = [
    { key: 'gpa', color: 'var(--role-analyst)', name: 'Average GPA' }
  ]

  const riskPieData = [
    { name: 'Low Risk', value: 72 },
    { name: 'Medium Risk', value: 18 },
    { name: 'High Risk', value: 10 }
  ]

  return (
    <PageLayout role="analyst">
      <PageHeader 
        title="Institutional Population Analytics" 
        description="Verify retention benchmarks, cross-compare department GPA averages, and examine sharded population metrics."
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '24px' }}>
        <SectionCard title="Departmental GPA Comparison">
          <BarChart data={gpaData} xKey="name" series={gpaSeries} />
        </SectionCard>

        <SectionCard title="Student Population Risk Breakdowns">
          <PieChart data={riskPieData} nameKey="name" valueKey="value" />
        </SectionCard>
      </div>
    </PageLayout>
  )
}

export default PopulationAnalytics
