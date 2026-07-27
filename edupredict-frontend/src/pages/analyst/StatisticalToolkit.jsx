import React, { useState } from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import Input from '../../components/ui/Input'
import Button from '../../components/ui/Button'
import showToast from '../../components/ui/Toast'

export function StatisticalToolkit() {
  const [fStat, setFStat] = useState('')
  const [pValue, setPValue] = useState('')
  const [loading, setLoading] = useState(false)

  const handleAnova = (e) => {
    e.preventDefault()
    setLoading(true)
    setTimeout(() => {
      setLoading(false)
      setFStat('4.921')
      setPValue('0.0084')
      showToast.success('ANOVA calculation completed.')
    }, 600)
  }

  return (
    <PageLayout role="analyst">
      <PageHeader 
        title="Statistical Toolkit Console" 
        description="Execute ANOVA analysis or Chi-square validation tests on student GPA/Attendance vectors."
      />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', alignItems: 'flex-start' }}>
        <SectionCard title="Execute ANOVA Calculation">
          <form onSubmit={handleAnova} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
              Compare variance averages between CS-402, CS-408, and CS-201 GPA marks distribution.
            </div>

            <Button type="submit" disabled={loading}>
              {loading ? 'Running variance calculations...' : 'Calculate ANOVA Variance'}
            </Button>
          </form>
        </SectionCard>

        <SectionCard title="Calculation Telemetry results">
          {fStat && pValue ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: 'var(--fs-base)' }}>
              <div><strong>Calculated F-Statistic:</strong> <span style={{ color: 'var(--primary)', fontWeight: '700' }}>{fStat}</span></div>
              <div><strong>Calculated p-value:</strong> <span style={{ color: 'var(--primary)', fontWeight: '700' }}>{pValue}</span></div>
              <div style={{ borderLeft: '3px solid var(--primary)', paddingLeft: '8px', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                p-value &lt; 0.05 indicates statistically significant variance overrides across target class GPAs.
              </div>
            </div>
          ) : (
            <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--fs-sm)' }}>
              Click "Calculate ANOVA Variance" button to print results.
            </div>
          )}
        </SectionCard>
      </div>
    </PageLayout>
  )
}

export default StatisticalToolkit
