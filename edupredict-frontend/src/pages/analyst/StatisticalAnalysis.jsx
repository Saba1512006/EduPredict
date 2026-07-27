import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import Button from '../../components/ui/Button'
import Select from '../../components/ui/Select'
import showToast from '../../components/ui/Toast'
import analystService from '../../services/analystService'

const VARIABLES = [
  { value: 'attendance_percentage', label: 'Attendance %' },
  { value: 'cumulative_gpa', label: 'Cumulative GPA' },
  { value: 'study_hours_weekly', label: 'Weekly study hours' },
  { value: 'lms_logins_count', label: 'LMS logins' },
]
const cleanError = (e, f) => e?.response?.data?.error?.message || e?.message || f
const num = (v, d = 3) => (v == null || Number.isNaN(Number(v)) ? '—' : Number(v).toFixed(d))

const field = { display: 'flex', flexDirection: 'column', gap: '4px', fontSize: 'var(--fs-sm)', fontWeight: 600, color: 'var(--text-primary)' }
const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px' }
const tile = { background: 'var(--bg-hover)', border: 'var(--border-width) solid var(--border-color)', borderRadius: '12px', padding: '12px 14px' }
const tNum = { fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }
const tLbl = { fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: '2px' }
const note = { fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', margin: '12px 0 0', lineHeight: 1.5 }
const pill = (ok) => ({ display: 'inline-block', padding: '3px 10px', borderRadius: '999px', fontSize: 'var(--fs-xs)', fontWeight: 700,
  color: ok ? 'var(--status-low, #1f8a4c)' : 'var(--text-muted)', background: ok ? 'var(--status-low-bg, #e4f4ea)' : 'var(--bg-hover)' })

function Tile({ n, l }) { return <div style={tile}><div style={tNum}>{n}</div><div style={tLbl}>{l}</div></div> }

export function StatisticalAnalysis({ role = 'analyst' }) {
  const [departments, setDepartments] = React.useState([])
  // correlation
  const [cA, setCA] = React.useState('attendance_percentage')
  const [cB, setCB] = React.useState('cumulative_gpa')
  const [corr, setCorr] = React.useState(null); const [busyC, setBusyC] = React.useState(false)
  // distribution
  const [dMetric, setDMetric] = React.useState('cumulative_gpa')
  const [dist, setDist] = React.useState(null); const [busyD, setBusyD] = React.useState(false)
  // hypothesis
  const [hMetric, setHMetric] = React.useState('cumulative_gpa')
  const [hA, setHA] = React.useState(''); const [hB, setHB] = React.useState('')
  const [hyp, setHyp] = React.useState(null); const [busyH, setBusyH] = React.useState(false)
  // time-series
  const [ts, setTs] = React.useState(null); const [busyT, setBusyT] = React.useState(false)

  React.useEffect(() => {
    (async () => {
      try {
        const res = await analystService.runQuery({ groupBy: 'department', metrics: ['COUNT'] })
        const depts = (res.results || []).map((r) => r.group_field).filter(Boolean)
        setDepartments(depts)
        if (depts[0]) setHA(depts[0])
        if (depts[1]) setHB(depts[1])
      } catch { /* departments optional; hypothesis form stays disabled */ }
      try { setTs(await analystService.timeSeries()) } catch { /* shown on demand */ }
    })()
  }, [])

  const runCorr = async () => {
    if (cA === cB) { showToast.error('Choose two different variables to correlate.'); return }
    setBusyC(true)
    try { setCorr(await analystService.correlation(cA, cB)) }
    catch (e) { showToast.error(cleanError(e, 'Correlation could not be computed.')) } finally { setBusyC(false) }
  }
  const runDist = async () => {
    setBusyD(true)
    try { setDist(await analystService.distribution(dMetric)) }
    catch (e) { showToast.error(cleanError(e, 'Distribution could not be computed.')) } finally { setBusyD(false) }
  }
  const runHyp = async () => {
    if (!hA || !hB || hA === hB) { showToast.error('Choose two different departments to compare.'); return }
    setBusyH(true)
    try { setHyp(await analystService.hypothesisTest({ metric: hMetric, group_a: hA, group_b: hB })) }
    catch (e) { showToast.error(cleanError(e, 'The hypothesis test could not be run.')) } finally { setBusyH(false) }
  }
  const runTs = async () => {
    setBusyT(true)
    try { setTs(await analystService.timeSeries()); showToast.success('Enrolment demand trend refreshed.') }
    catch (e) { showToast.error(cleanError(e, 'The demand trend could not be computed.')) } finally { setBusyT(false) }
  }

  const varLabel = (v) => VARIABLES.find((x) => x.value === v)?.label || v

  return (
    <PageLayout role={role}>
      <PageHeader title="Statistical Analysis"
        description="Genuine SciPy statistics over recorded database values — correlation, distribution, hypothesis testing and enrolment-demand trend. Associations are never presented as causation." />

      <div style={{ display: 'grid', gap: '16px' }}>
        {/* Correlation */}
        <SectionCard title="Correlation analysis (Pearson)"
          actions={<Button size="sm" onClick={runCorr} disabled={busyC}>{busyC ? 'Computing…' : 'Compute correlation'}</Button>}>
          <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
            <label style={field}>Variable A<Select value={cA} onChange={(e) => setCA(e.target.value)}>{VARIABLES.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}</Select></label>
            <label style={field}>Variable B<Select value={cB} onChange={(e) => setCB(e.target.value)}>{VARIABLES.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}</Select></label>
          </div>
          {corr && <>
            <div style={{ ...grid, marginTop: '14px' }}>
              <Tile n={num(corr.correlation_coefficient)} l="Pearson r" />
              <Tile n={num(corr.p_value, 4)} l="p-value" />
              <Tile n={corr.sample_size} l="Sample size" />
              <div style={tile}><div><span style={pill(corr.statistically_significant_at_0_05)}>{corr.statistically_significant_at_0_05 ? 'Significant' : 'Not significant'}</span></div><div style={tLbl}>at α = 0.05</div></div>
            </div>
            <p style={note}>{corr.interpretation}</p>
          </>}
        </SectionCard>

        {/* Distribution */}
        <SectionCard title="Distribution & normality"
          actions={<Button size="sm" onClick={runDist} disabled={busyD}>{busyD ? 'Computing…' : 'Analyse distribution'}</Button>}>
          <label style={{ ...field, maxWidth: '260px' }}>Metric<Select value={dMetric} onChange={(e) => setDMetric(e.target.value)}>{VARIABLES.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}</Select></label>
          {dist && <>
            <div style={{ ...grid, marginTop: '14px' }}>
              <Tile n={num(dist.mean)} l="Mean" />
              <Tile n={num(dist.median)} l="Median" />
              <Tile n={num(dist.std_deviation)} l="Std deviation" />
              <Tile n={`${num(dist.minimum)} – ${num(dist.maximum)}`} l="Min – Max" />
              <Tile n={dist.sample_size} l="Sample size" />
            </div>
            <p style={note}>Normality ({dist.normality?.method}): statistic {num(dist.normality?.statistic)}, p = {num(dist.normality?.p_value, 4)} — {Number(dist.normality?.p_value) > 0.05 ? 'consistent with a normal distribution' : 'departs from normality'} at α = 0.05.</p>
          </>}
        </SectionCard>

        {/* Hypothesis */}
        <SectionCard title="Hypothesis test — Welch two-sample t-test"
          actions={<Button size="sm" onClick={runHyp} disabled={busyH || departments.length < 2}>{busyH ? 'Testing…' : 'Run t-test'}</Button>}>
          {departments.length < 2 ? <div style={{ color: 'var(--text-muted)' }}>At least two departments with recorded values are required to compare groups.</div> : <>
            <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
              <label style={field}>Metric<Select value={hMetric} onChange={(e) => setHMetric(e.target.value)}>{VARIABLES.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}</Select></label>
              <label style={field}>Department A<Select value={hA} onChange={(e) => setHA(e.target.value)}>{departments.map((d) => <option key={d} value={d}>{d}</option>)}</Select></label>
              <label style={field}>Department B<Select value={hB} onChange={(e) => setHB(e.target.value)}>{departments.map((d) => <option key={d} value={d}>{d}</option>)}</Select></label>
            </div>
            {hyp && <>
              <div style={{ ...grid, marginTop: '14px' }}>
                <Tile n={num(hyp.group_a_mean)} l={`${hyp.group_a} mean (n=${hyp.group_a_sample_size})`} />
                <Tile n={num(hyp.group_b_mean)} l={`${hyp.group_b} mean (n=${hyp.group_b_sample_size})`} />
                <Tile n={num(hyp.test_statistic)} l="t-statistic" />
                <Tile n={num(hyp.p_value, 4)} l="p-value" />
                <div style={tile}><div><span style={pill(hyp.significant_difference_detected)}>{hyp.significant_difference_detected ? 'Significant' : 'No difference'}</span></div><div style={tLbl}>at α = {hyp.alpha}</div></div>
              </div>
              <p style={note}>{hyp.interpretation_plain_language}</p>
            </>}
          </>}
        </SectionCard>

        {/* Time-series / demand */}
        <SectionCard title="Course-demand trend (enrolment time-series)"
          actions={<Button size="sm" onClick={runTs} disabled={busyT}>{busyT ? 'Computing…' : 'Refresh trend'}</Button>}>
          {!ts ? <div style={{ color: 'var(--text-muted)' }}>Run the trend to estimate demand from recorded semester enrolment counts.</div> : <>
            <div style={grid}>
              <Tile n={ts.trend?.direction || '—'} l="Trend direction" />
              <Tile n={num(ts.trend?.slope_enrollments_per_period, 1)} l="Slope (enrolments / period)" />
              <Tile n={num(ts.trend?.r_squared)} l="R²" />
              <Tile n={ts.forecast?.[0]?.forecasted_enrollment_count ?? '—'} l="Next-period forecast" />
            </div>
            <div style={{ overflowX: 'auto', marginTop: '14px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-sm)' }}>
                <thead><tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', background: 'var(--bg-hover)' }}>
                  <th style={{ padding: '9px 12px' }}>Period</th><th style={{ padding: '9px 12px' }}>Recorded enrolments</th><th style={{ padding: '9px 12px' }}>Fitted</th>
                </tr></thead>
                <tbody>
                  {(ts.observations || []).map((o) => (
                    <tr key={o.period_index} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                      <td style={{ padding: '9px 12px' }}>{o.period}</td>
                      <td style={{ padding: '9px 12px', fontVariantNumeric: 'tabular-nums' }}>{o.enrollment_count}</td>
                      <td style={{ padding: '9px 12px', fontVariantNumeric: 'tabular-nums', color: 'var(--text-muted)' }}>{num(ts.trend?.fitted_values?.[o.period_index], 1)}</td>
                    </tr>
                  ))}
                  {(ts.forecast || []).map((f) => (
                    <tr key={`f-${f.period_index}`} style={{ borderBottom: 'var(--border-width) solid var(--border-color)', color: 'var(--primary)' }}>
                      <td style={{ padding: '9px 12px', fontWeight: 700 }}>Forecast · {f.period}</td>
                      <td style={{ padding: '9px 12px', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{f.forecasted_enrollment_count}</td>
                      <td style={{ padding: '9px 12px' }}>—</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p style={note}>{ts.method}. {ts.limitations}</p>
          </>}
        </SectionCard>
      </div>
    </PageLayout>
  )
}

export default StatisticalAnalysis
