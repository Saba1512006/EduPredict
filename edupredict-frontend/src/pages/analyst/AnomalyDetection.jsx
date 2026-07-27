import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import StatusBadge from '../../components/data/StatusBadge'
import Button from '../../components/ui/Button'
import showToast from '../../components/ui/Toast'
import analystService from '../../services/analystService'

function cleanError(error, fallback) {
  return error?.response?.data?.error?.message || error?.message || fallback
}
function when(value) {
  if (!value) return 'Not recorded'
  const d = new Date(String(value).includes('T') ? value : `${String(value).replace(' ', 'T')}Z`)
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString()
}
function fences(expectedRange) {
  try {
    const r = typeof expectedRange === 'string' ? JSON.parse(expectedRange) : expectedRange
    if (r && (r.lower_fence != null || r.upper_fence != null)) {
      return `[${Number(r.lower_fence).toFixed(1)}, ${Number(r.upper_fence).toFixed(1)}]`
    }
    return '—'
  } catch { return '—' }
}

const tile = { background: 'var(--bg-hover)', border: 'var(--border-width) solid var(--border-color)', borderRadius: '12px', padding: '14px 16px' }
const tileNum = { fontSize: '26px', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }
const tileLbl = { fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: '4px' }

export function AnomalyDetection({ role = 'analyst' }) {
  const [anomalies, setAnomalies] = React.useState([])
  const [scan, setScan] = React.useState(null)
  const [loading, setLoading] = React.useState(true)
  const [scanning, setScanning] = React.useState(false)
  const [error, setError] = React.useState('')

  const loadList = React.useCallback(async ({ notify = false } = {}) => {
    setLoading(true); setError('')
    try {
      setAnomalies(await analystService.listAnomalies() || [])
      if (notify) showToast.success('Anomaly registry refreshed from the backend.')
    } catch (e) { setError(cleanError(e, 'Recorded anomalies could not be loaded.')) }
    finally { setLoading(false) }
  }, [])

  React.useEffect(() => { loadList() }, [loadList])

  const runScan = async () => {
    setScanning(true); setError('')
    try {
      const result = await analystService.scanAnomalies()
      setScan(result)
      await loadList()
      showToast.success(`Scan complete: ${result.students_scanned} students checked, ${result.created} new anomalies recorded.`)
    } catch (e) { showToast.error(cleanError(e, 'The anomaly scan could not be completed.')) }
    finally { setScanning(false) }
  }

  return (
    <PageLayout role={role}>
      <PageHeader
        title="Anomaly Detection"
        description="Deterministic valid-range and Tukey IQR checks over recorded student metrics. Detected outliers are persisted as reviewable anomalies — no fabricated flags."
        actions={<Button onClick={runScan} disabled={scanning}>{scanning ? 'Scanning…' : 'Run anomaly scan'}</Button>}
      />

      {error && <div role="alert" style={{ background: 'var(--status-high-bg, #fbe6e8)', color: 'var(--status-high, #c02b3a)', border: 'var(--border-width) solid var(--border-color)', borderRadius: '10px', padding: '12px 14px', marginBottom: '14px', display: 'flex', gap: '12px', justifyContent: 'space-between', alignItems: 'center' }}><span>{error}</span><Button size="sm" variant="secondary" onClick={() => loadList({ notify: true })}>Retry</Button></div>}

      {scan && (
        <SectionCard title="Latest scan result">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px' }}>
            <div style={tile}><div style={tileNum}>{scan.students_scanned}</div><div style={tileLbl}>Students scanned</div></div>
            <div style={tile}><div style={tileNum}>{scan.candidates_detected}</div><div style={tileLbl}>Outlier candidates</div></div>
            <div style={tile}><div style={tileNum}>{scan.created}</div><div style={tileLbl}>New anomalies recorded</div></div>
            <div style={tile}><div style={tileNum}>{scan.existing_open_matches}</div><div style={tileLbl}>Already-open matches</div></div>
          </div>
          <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', margin: '12px 0 0' }}>
            Method: {scan.method} · IQR multiplier {scan.rules?.iqr_multiplier} · minimum sample {scan.rules?.iqr_minimum_sample} · fields: {(scan.rules?.iqr_fields || []).join(', ')}.
            {scan.causal_claim === false && ' Outliers are data-quality signals, not causal or disciplinary judgements.'}
          </p>
        </SectionCard>
      )}

      <SectionCard title={`Recorded anomalies (${anomalies.length})`} actions={<Button size="sm" variant="secondary" onClick={() => loadList({ notify: true })} disabled={loading}>Refresh</Button>}>
        {loading ? <div role="status" style={{ color: 'var(--text-muted)' }}>Loading recorded anomalies…</div>
          : anomalies.length === 0 ? <div style={{ color: 'var(--text-muted)' }}>No anomalies are currently recorded. Run a scan to check the latest student metrics.</div>
          : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-sm)' }}>
                <thead>
                  <tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', background: 'var(--bg-hover)' }}>
                    {['Anomaly', 'Type', 'Student / segment', 'Recorded value', 'Expected IQR fences', 'Severity', 'Status', 'Detected'].map((h) =>
                      <th key={h} style={{ padding: '10px 12px', fontWeight: 700, whiteSpace: 'nowrap' }}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {anomalies.map((a) => (
                    <tr key={a.id} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                      <td style={{ padding: '10px 12px' }}><strong>{a.title}</strong><div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', maxWidth: '320px' }}>{a.description}</div></td>
                      <td style={{ padding: '10px 12px', textTransform: 'capitalize' }}>{a.anomaly_type}</td>
                      <td style={{ padding: '10px 12px', fontWeight: 600 }}>{a.affected_segment || '—'}</td>
                      <td style={{ padding: '10px 12px', fontVariantNumeric: 'tabular-nums' }}>{a.detected_value ?? '—'}</td>
                      <td style={{ padding: '10px 12px', fontFamily: 'var(--font-mono, monospace)', fontSize: 'var(--fs-xs)' }}>{fences(a.expected_range)}</td>
                      <td style={{ padding: '10px 12px' }}><StatusBadge status={a.severity} /></td>
                      <td style={{ padding: '10px 12px' }}><StatusBadge status={a.status} /></td>
                      <td style={{ padding: '10px 12px', whiteSpace: 'nowrap', color: 'var(--text-muted)', fontSize: 'var(--fs-xs)' }}>{when(a.detected_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </SectionCard>
    </PageLayout>
  )
}

export default AnomalyDetection
