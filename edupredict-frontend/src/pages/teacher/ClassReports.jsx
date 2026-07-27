import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import LineChart from '../../components/charts/LineChart'
import DataExportButton from '../../components/data/DataExportButton'

export function ClassReports() {
  const perfData = [
    { week: 'Week 2', avgMarks: 62 },
    { week: 'Week 4', avgMarks: 68 },
    { week: 'Week 6', avgMarks: 72 },
    { week: 'Week 8', avgMarks: 75 }
  ]

  const perfSeries = [
    { key: 'avgMarks', color: 'var(--role-teacher)', name: 'Average Class Marks %' }
  ]

  const reportHeaders = {
    week: 'Academic Week',
    avgMarks: 'Class Average Marks'
  }

  return (
    <PageLayout role="teacher">
      <div id="class-report-view">
        <PageHeader 
          title="Class Performance Reports" 
          description="Build average term progression line vectors and export performance datasets."
          actions={
            <DataExportButton 
              data={perfData} 
              headers={reportHeaders} 
              elementId="class-report-view" 
              filename="class_performance" 
            />
          }
        />

        <SectionCard title="Weekly Class Assessment Marks Trend">
          <LineChart data={perfData} xKey="week" series={perfSeries} />
        </SectionCard>
      </div>
    </PageLayout>
  )
}

export default ClassReports
