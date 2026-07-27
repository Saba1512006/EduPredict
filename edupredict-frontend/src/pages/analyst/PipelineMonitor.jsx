import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import ProgressBar from '../../components/charts/ProgressBar'
import LineChart from '../../components/charts/LineChart'

export function PipelineMonitor() {
  const throughputData = [
    { time: '10s', clicks: 120 },
    { time: '20s', clicks: 150 },
    { time: '30s', clicks: 280 },
    { time: '40s', clicks: 190 },
    { time: '50s', clicks: 220 },
    { time: '60s', clicks: 140 }
  ]

  const throughputSeries = [
    { key: 'clicks', color: 'var(--primary)', name: 'Logs Processed / Sec' }
  ]

  return (
    <PageLayout role="analyst">
      <PageHeader 
        title="Spark Pipeline Diagnostics Monitor" 
        description="Verify real-time clickstream ingest rates, cluster memory load profiles, and executor thread logs."
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '24px' }}>
        {/* Hardware telemetry */}
        <SectionCard title="Active Cluster Load Averages">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', padding: '10px 0' }}>
            <ProgressBar label="Active Kafka Broker Threads" value={34} max={100} color="var(--primary)" />
            <ProgressBar label="Spark Executor Core Allocation" value={82} max={100} color="var(--role-teacher)" />
            <ProgressBar label="MongoDB Storage Pool capacity" value={45} max={100} color="var(--role-student)" />
          </div>
        </SectionCard>

        {/* Ingest logs */}
        <SectionCard title="Weekly Log Throughput Speed">
          <LineChart data={throughputData} xKey="time" series={throughputSeries} />
        </SectionCard>
      </div>
    </PageLayout>
  )
}

export default PipelineMonitor
