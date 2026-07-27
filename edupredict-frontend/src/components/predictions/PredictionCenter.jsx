import React, { useEffect, useMemo, useState } from 'react'
import PageLayout from '../layout/PageLayout'
import PageHeader from '../layout/PageHeader'
import Button from '../ui/Button'
import predictionService from '../../services/predictionService'
import { useAuthStore } from '../../store/authStore'
import './PredictionCenter.css'

const numericFields = [
  ['age', 'Age', 10, 100], ['previous_score', 'Previous score', 0, 100], ['current_score', 'Current score', 0, 100],
  ['failed_subjects', 'Failed subjects', 0], ['assignment_completion_rate', 'Assignment completion %', 0, 100],
  ['attendance_percentage', 'Attendance %', 0, 100], ['lms_login_frequency', 'LMS login frequency', 0],
  ['average_session_duration', 'Average session duration', 0], ['engagement_score', 'Engagement score', 0, 100]
]
const categoricalFields = [
  ['gender', 'Gender'], ['course', 'Course'], ['semester', 'Semester'], ['financial_support', 'Financial support']
]
const FEATURE_LABELS = Object.fromEntries([...numericFields, ...categoricalFields].map(([key, label]) => [key, label]))

const errorMessage = (error) => error?.response?.data?.error?.message || error?.message || 'The request could not be completed.'
const percent = (value) => typeof value === 'number' ? `${(value * 100).toFixed(2)}%` : 'Not recorded'
const when = (value) => value ? new Date(value).toLocaleString() : 'Not recorded'
const riskHeadline = (level, label) => {
  const outcome = label === 'at_risk' ? 'flagged as at risk of dropping out' : 'predicted to stay enrolled (retained)'
  const lead = { high: 'High concern', medium: 'Some concern', low: 'Low concern' }[String(level || '').toLowerCase()] || 'Result'
  return `${lead} — this student is ${outcome} this term.`
}

function RiskPill({ level }) {
  return <span className={`prediction-risk prediction-risk-${String(level || '').toLowerCase()}`}>{level || 'Not recorded'}</span>
}

export default function PredictionCenter({ layoutRole, title = 'Academic Risk Predictions' }) {
  const user = useAuthStore((state) => state.user)
  const role = user?.role
  const canBatch = role === 'super_admin' || role === 'analyst' || role === 'analyst_agent'
  const canResolve = role !== 'student'
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [students, setStudents] = useState([])
  const [datasets, setDatasets] = useState([])
  const [history, setHistory] = useState([])
  const [summary, setSummary] = useState(null)
  const [alerts, setAlerts] = useState([])
  const [studentId, setStudentId] = useState('')
  const [features, setFeatures] = useState({})
  const [datasetId, setDatasetId] = useState('')
  const [result, setResult] = useState(null)
  const [batchResult, setBatchResult] = useState(null)
  const [resolutionNotes, setResolutionNotes] = useState({})

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const calls = [predictionService.students(), predictionService.history(), predictionService.summary(), predictionService.alerts()]
      if (canBatch) calls.push(predictionService.datasets())
      const responses = await Promise.all(calls)
      const studentRows = responses[0].data?.students || []
      setStudents(studentRows)
      setHistory(responses[1].data?.predictions || [])
      setSummary(responses[2].data || null)
      setAlerts(responses[3].data?.alerts || [])
      if (canBatch) {
        const datasetRows = responses[4].data?.datasets || []
        setDatasets(datasetRows)
        setDatasetId((current) => current || String(datasetRows.find((item) => item.eligible)?.id || ''))
      }
      const first = studentRows.find((item) => item.prediction_ready)
      if (first && !studentId) {
        setStudentId(first.student_id)
        setFeatures(first.features || {})
      }
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const selectedStudent = useMemo(
    () => students.find((item) => item.student_id === studentId), [students, studentId]
  )

  const chooseStudent = (value) => {
    setStudentId(value)
    const selected = students.find((item) => item.student_id === value)
    setFeatures(selected?.features || {})
    setResult(null)
  }

  const runSingle = async (event) => {
    event.preventDefault()
    setBusy('single'); setError(''); setResult(null)
    try {
      const response = await predictionService.single({ studentId, features })
      setResult(response.data)
      await load()
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally { setBusy('') }
  }

  const runBatch = async () => {
    setBusy('batch'); setError(''); setBatchResult(null)
    try {
      const response = await predictionService.batch(Number(datasetId))
      setBatchResult(response.data)
      await load()
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally { setBusy('') }
  }

  const markRead = async (id) => {
    setBusy(`read-${id}`)
    try { await predictionService.markRead(id); await load() } catch (requestError) { setError(errorMessage(requestError)) } finally { setBusy('') }
  }

  const resolve = async (id) => {
    setBusy(`resolve-${id}`)
    try { await predictionService.resolve(id, resolutionNotes[id] || 'Reviewed with appropriate academic context.'); await load() } catch (requestError) { setError(errorMessage(requestError)) } finally { setBusy('') }
  }

  const exportCsv = async () => {
    setBusy('export')
    try {
      const blob = await predictionService.exportCsv()
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url; anchor.download = 'prediction_history.csv'; anchor.click()
      URL.revokeObjectURL(url)
    } catch (requestError) { setError(errorMessage(requestError)) } finally { setBusy('') }
  }

  const disclaimer = summary?.disclaimer || result?.disclaimer

  return (
    <PageLayout role={layoutRole}>
      <PageHeader title={title} description="Run and review persisted predictions from the active verified model pipeline." actions={<Button variant="secondary" onClick={exportCsv} disabled={busy === 'export'}>{busy === 'export' ? 'Preparing…' : 'Export CSV'}</Button>} />
      {error && <div className="prediction-error" role="alert"><span>{error}</span><button type="button" onClick={load}>Retry</button></div>}
      {disclaimer && <div className="prediction-disclaimer"><strong>Decision-support notice:</strong> {disclaimer}</div>}

      {loading ? <div className="prediction-empty">Loading persisted prediction evidence…</div> : <>
        <section className="prediction-grid prediction-kpis" aria-label="Risk distribution">
          {['Low', 'Medium', 'High'].map((level) => <article className="prediction-card" key={level}><span>{level} risk</span><strong>{summary?.risk_distribution?.[level] ?? 0}</strong></article>)}
          <article className="prediction-card"><span>Total predictions</span><strong>{summary?.total ?? 0}</strong></article>
        </section>

        <section className="prediction-grid prediction-actions">
          <article className="prediction-card">
            <div className="prediction-heading"><div><span>Verified pipeline</span><h2>Single-student prediction</h2></div></div>
            <form onSubmit={runSingle} className="prediction-form">
              <label>Student<select value={studentId} onChange={(event) => chooseStudent(event.target.value)} required><option value="">Select a prediction-ready student</option>{students.map((item) => <option key={item.student_id} value={item.student_id} disabled={!item.prediction_ready}>{item.student_id} — {item.name}{item.prediction_ready ? '' : ' (schema unavailable)'}</option>)}</select></label>
              {selectedStudent && <p className="prediction-note">Feature values came from {selectedStudent.feature_source === 'validated_ingestion' ? 'the latest validated ingestion row' : 'the persisted student profile'}. Missing optional model inputs remain blank and are handled by the saved preprocessing pipeline; they are not converted to fake values.</p>}
              <div className="prediction-fields">
                {numericFields.map(([key, label, min, max]) => <label key={key}>{label}<input type="number" step="any" min={min} max={max} value={features[key] ?? ''} onChange={(event) => setFeatures((current) => ({ ...current, [key]: event.target.value === '' ? null : Number(event.target.value) }))} /></label>)}
                {categoricalFields.map(([key, label]) => <label key={key}>{label}<input value={features[key] === true ? 'yes' : features[key] === false ? 'no' : features[key] ?? ''} onChange={(event) => setFeatures((current) => ({ ...current, [key]: event.target.value }))} /></label>)}
              </div>
              <Button type="submit" disabled={!studentId || busy === 'single'}>{busy === 'single' ? 'Running verified model…' : 'Create prediction'}</Button>
            </form>
            {result && <div className="prediction-result-human" data-testid="single-result">
              <div className="prediction-result-headline"><RiskPill level={result.risk_level} /><p>{riskHeadline(result.risk_level, result.predicted_label)}</p></div>
              <div className="prediction-meter-track"><div className={`prediction-meter-fill prediction-meter-${String(result.risk_level || '').toLowerCase()}`} style={{ width: `${Math.min(100, Math.max(0, result.risk_score ?? 0))}%` }} /></div>
              <div className="prediction-meter-labels"><span>Chance of dropping out: <b>{percent(result.dropout_probability)}</b></span><span>Chance of staying enrolled: <b>{percent(result.retention_probability)}</b></span></div>
              {result.explanation?.top_global_features?.length > 0 && <div className="prediction-result-factors"><span className="prediction-result-factors-label">Factors the model weighs most</span><ul>{result.explanation.top_global_features.map((item) => <li key={item.feature}>{FEATURE_LABELS[item.feature] || item.feature}{features[item.feature] !== undefined && features[item.feature] !== null && features[item.feature] !== '' ? <> — <b>{String(features[item.feature])}</b></> : null}</li>)}</ul></div>}
              <p className="prediction-result-footnote">Based on model {result.model_version} · {when(result.created_at)}. These factors are general patterns learned across many students, not proof of why this specific student scored this way — add your own classroom context before acting.</p>
            </div>}
          </article>

          {canBatch && <article className="prediction-card">
            <div className="prediction-heading"><div><span>Validated dataset</span><h2>Batch prediction</h2></div></div>
            <label>Completed dataset<select value={datasetId} onChange={(event) => setDatasetId(event.target.value)}><option value="">Select dataset</option>{datasets.map((item) => <option key={item.id} value={item.id} disabled={!item.eligible}>{item.name} · {item.row_count} rows{item.eligible ? '' : ' (not eligible)'}</option>)}</select></label>
            <p className="prediction-note">Every row is schema-checked and all results are persisted with the active model version.</p>
            <Button onClick={runBatch} disabled={!datasetId || busy === 'batch'}>{busy === 'batch' ? 'Scoring validated rows…' : 'Run batch prediction'}</Button>
            {batchResult && <div className="prediction-result" data-testid="batch-result"><strong>{batchResult.total} predictions persisted</strong><p>Batch: {batchResult.batch_key}</p><p>Model: {batchResult.model_version}</p><div className="prediction-mini-distribution">{Object.entries(batchResult.risk_distribution || {}).map(([level, count]) => <span key={level}><RiskPill level={level} /> {count}</span>)}</div></div>}
          </article>}
        </section>

        <section className="prediction-card">
          <div className="prediction-heading"><div><span>Persisted evidence</span><h2>Prediction history</h2></div></div>
          {!history.length ? <div className="prediction-empty">No authorized prediction history exists yet.</div> : <div className="prediction-table-wrap"><table><thead><tr><th>Student</th><th>Risk</th><th>Probabilities</th><th>Class</th><th>Model</th><th>Created</th></tr></thead><tbody>{history.map((item) => <tr key={item.prediction_key}><td><b>{item.student_id}</b><small>{item.student_name}</small></td><td><RiskPill level={item.risk_level} /> {item.risk_score?.toFixed(2)}</td><td>Dropout {percent(item.dropout_probability)}<small>Retention {percent(item.retention_probability)}</small></td><td>{item.predicted_label}</td><td>{item.model_version}</td><td>{when(item.created_at)}</td></tr>)}</tbody></table></div>}
        </section>

        <section className="prediction-grid prediction-lists">
          <article className="prediction-card"><div className="prediction-heading"><div><span>Prioritization</span><h2>High-risk list</h2></div></div>{!summary?.high_risk?.length ? <div className="prediction-empty">No high-risk prediction is visible in your authorized scope.</div> : summary.high_risk.map((item) => <div className="prediction-list-row" key={item.prediction_key}><div><b>{item.student_id} · {item.student_name}</b><small>{item.model_version} · {when(item.created_at)}</small></div><RiskPill level={item.risk_level} /></div>)}</article>
          <article className="prediction-card"><div className="prediction-heading"><div><span>Action lifecycle</span><h2>Alert centre</h2></div></div>{!alerts.length ? <div className="prediction-empty">No academic-risk alerts are visible in your authorized scope.</div> : alerts.map((alert) => <div className="prediction-alert" key={alert.alert_key || alert.id}><div><RiskPill level={alert.risk_level} /><b>{alert.student_id} · {alert.student_name}</b><small>{alert.reason}</small><small>{alert.model_version} · {when(alert.created_at)} · {alert.status}</small></div><div className="prediction-alert-actions">{alert.unread && <Button size="sm" variant="secondary" disabled={busy === `read-${alert.id}`} onClick={() => markRead(alert.id)}>Mark read</Button>}{canResolve && alert.status !== 'resolved' && <><input aria-label={`Resolution note for ${alert.student_id}`} placeholder="Resolution note" value={resolutionNotes[alert.id] || ''} onChange={(event) => setResolutionNotes((current) => ({ ...current, [alert.id]: event.target.value }))} /><Button size="sm" disabled={busy === `resolve-${alert.id}`} onClick={() => resolve(alert.id)}>Resolve</Button></>}</div></div>)}</article>
        </section>
      </>}
    </PageLayout>
  )
}
