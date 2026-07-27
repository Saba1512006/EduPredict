import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import Button from '../../components/ui/Button'
import showToast from '../../components/ui/Toast'
import analystService from '../../services/analystService'

const cleanError = (e, f) => e?.response?.data?.error?.message || e?.message || f
const pct = (v) => (v == null || Number.isNaN(Number(v)) ? '—' : `${Number(v).toFixed(1)}%`)
const prob = (v) => (v == null ? '—' : `${(Number(v) * 100).toFixed(0)}%`)

const tile = { background: 'var(--bg-hover)', border: 'var(--border-width) solid var(--border-color)', borderRadius: '12px', padding: '14px 16px' }
const tNum = { fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }
const tLbl = { fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: '3px' }
const th = { padding: '9px 12px', fontWeight: 700, whiteSpace: 'nowrap' }
const td = { padding: '9px 12px' }

export function PopulationRetention({ role = 'analyst' }) {
  const [retention, setRetention] = React.useState([])
  const [cohort, setCohort] = React.useState(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState('')

  const load = React.useCallback(async ({ notify = false } = {}) => {
    setLoading(true); setError('')
    try {
      const [ret, coh] = await Promise.all([
        analystService.populationRetention(),
        analystService.cohortRetention(),
      ])
      setRetention(Array.isArray(ret) ? ret : [])
      setCohort(coh)
      if (notify) showToast.success('Retention analytics refreshed from the backend.')
    } catch (e) { setError(cleanError(e, 'Retention analytics could not be loaded.')) }
    finally { setLoading(false) }
  }, [])

  React.useEffect(() => { load() }, [load])

  const labels = cohort?.semester_labels || []
  const overallRate = retention.length
    ? retention.reduce((s, r) => s + Number(r.retention_rate_percentage || 0), 0) / retention.length
    : null

  return (
    <PageLayout role={role}>
      <PageHeader title="Population & Retention Analytics"
        description="Semester-to-semester student retention and cohort survival from recorded enrolments — the dropout-rate signal the platform is built to surface."
        actions={<Button size="sm" variant="secondary" onClick={() => load({ notify: true })} disabled={loading}>Refresh</Button>} />

      {error && <div role="alert" style={{ background: 'var(--status-high-bg, #fbe6e8)', color: 'var(--status-high, #c02b3a)', border: 'var(--border-width) solid var(--border-color)', borderRadius: '10px', padding: '12px 14px', marginBottom: '14px', display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'center' }}><span>{error}</span><Button size="sm" variant="secondary" onClick={() => load({ notify: true })}>Retry</Button></div>}

      {loading ? <div role="status" style={{ color: 'var(--text-muted)' }}>Loading retention analytics…</div> : <div style={{ display: 'grid', gap: '16px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px' }}>
          <div style={tile}><div style={tNum}>{overallRate == null ? '—' : pct(overallRate)}</div><div style={tLbl}>Average retention across transitions</div></div>
          <div style={tile}><div style={tNum}>{retention.length}</div><div style={tLbl}>Semester transitions recorded</div></div>
          <div style={tile}><div style={tNum}>{cohort?.survival_curves?.length ?? 0}</div><div style={tLbl}>Cohort segments tracked</div></div>
        </div>

        <SectionCard title="Semester-to-semester retention">
          {retention.length === 0 ? <div style={{ color: 'var(--text-muted)' }}>No consecutive-semester enrolment transitions are recorded yet.</div> : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-sm)' }}>
                <thead><tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', background: 'var(--bg-hover)' }}>
                  <th style={th}>Transition</th><th style={th}>Starting students</th><th style={th}>Retained</th><th style={th}>Retention rate</th>
                </tr></thead>
                <tbody>
                  {retention.map((r, i) => (
                    <tr key={i} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                      <td style={{ ...td, fontWeight: 600 }}>{r.semester_transition}</td>
                      <td style={{ ...td, fontVariantNumeric: 'tabular-nums' }}>{r.starting_students}</td>
                      <td style={{ ...td, fontVariantNumeric: 'tabular-nums' }}>{r.retained_students}</td>
                      <td style={{ ...td, fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>{pct(r.retention_rate_percentage)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {retention[0]?.method && <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', margin: '12px 0 0' }}>{retention[0].method}</p>}
        </SectionCard>

        <SectionCard title="Cohort survival by segment">
          {!cohort?.survival_curves?.length ? <div style={{ color: 'var(--text-muted)' }}>No cohort survival data is available yet.</div> : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-sm)' }}>
                <thead><tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', background: 'var(--bg-hover)' }}>
                  <th style={th}>Segment</th><th style={th}>Baseline</th>{labels.map((l) => <th key={l} style={th}>{l}</th>)}
                </tr></thead>
                <tbody>
                  {cohort.survival_curves.map((c) => (
                    <tr key={c.segment} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                      <td style={{ ...td, fontWeight: 600 }}>{c.segment}</td>
                      <td style={{ ...td, color: 'var(--text-muted)', fontSize: 'var(--fs-xs)' }}>n={c.baseline_size}</td>
                      {(c.survival_probability || []).map((p, i) => (
                        <td key={i} style={{ ...td, fontVariantNumeric: 'tabular-nums' }}>
                          {p == null ? '—' : <span style={{ fontWeight: 700 }}>{prob(p)}</span>}
                          {c.active_counts?.[i] != null && <span style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-xs)' }}> ({c.active_counts[i]})</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', margin: '12px 0 0' }}>
            {cohort?.method}{cohort?.limitation ? ` · ${cohort.limitation}` : ''}
          </p>
        </SectionCard>
      </div>}
    </PageLayout>
  )
}

export default PopulationRetention
