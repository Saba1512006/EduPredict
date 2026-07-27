import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import ProgressBar from '../../components/charts/ProgressBar'
import LineChart from '../../components/charts/LineChart'

export function SystemMonitoring() {
  const latencyData = [
    { time: '00:00', ms: 12 },
    { time: '04:00', ms: 14 },
    { time: '08:00', ms: 28 },
    { time: '12:00', ms: 32 },
    { time: '16:00', ms: 24 },
    { time: '20:00', ms: 15 }
  ]

  const latencySeries = [
    { key: 'ms', color: 'var(--primary)', name: 'API Latency (ms)' }
  ]

  return (
    <PageLayout role="admin">
      <PageHeader 
        title="System Diagnostic Monitor" 
        description="Monitor system cluster diagnostics, hardware load profiles, NameNode performance, and API route response latency histograms."
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '24px' }}>
        {/* Core load */}
        <SectionCard title="Hadoop NameNode Daemon Load Profiles">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', padding: '10px 0' }}>
            <ProgressBar label="Active JVM Heap Memory Allocation" value={68} max={100} color="var(--primary)" />
            <ProgressBar label="Hadoop Node Cluster Core Load" value={42} max={100} color="var(--role-teacher)" />
            <ProgressBar label="DFS Disk Sharding Storage Limit" value={51} max={100} color="var(--role-student)" />
            <ProgressBar label="Zookeeper Quorum Synchronizer Threads" value={82} max={100} color="var(--role-analyst)" />
          </div>
        </SectionCard>

        {/* API response latencies */}
        <SectionCard title="Average API Endpoint Latency (ms)">
          <LineChart data={latencyData} xKey="time" series={latencySeries} />
        </SectionCard>
      </div>
    </PageLayout>
  )
}

export default SystemMonitoring
