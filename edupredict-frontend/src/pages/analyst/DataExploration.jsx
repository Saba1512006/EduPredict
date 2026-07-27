import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import Button from '../../components/ui/Button'
import Select from '../../components/ui/Select'
import Input from '../../components/ui/Input'
import Modal from '../../components/ui/Modal'
import FormGroup from '../../components/forms/FormGroup'
import FormLabel from '../../components/forms/FormLabel'
import showToast from '../../components/ui/Toast'
import analystService from '../../services/analystService'

const cleanError = (e, f) => e?.response?.data?.error?.message || e?.message || f
const GROUP_OPTIONS = [
  { value: '', label: 'No grouping (overall)' },
  { value: 'department', label: 'Department' },
  { value: 'semester', label: 'Semester' },
  { value: 'course', label: 'Course' },
  { value: 'risk_level', label: 'Status / risk level' },
]
const field = { display: 'flex', flexDirection: 'column', gap: '4px', fontSize: 'var(--fs-sm)', fontWeight: 600, color: 'var(--text-primary)' }
const num = (v, d = 2) => (v == null || v === '' || Number.isNaN(Number(v)) ? '—' : Number(v).toFixed(d))

export function DataExploration({ role = 'analyst' }) {
  const [groupBy, setGroupBy] = React.useState('department')
  const [metricCount, setMetricCount] = React.useState(true)
  const [metricAvg, setMetricAvg] = React.useState(true)
  const [fDept, setFDept] = React.useState('')
  const [fAttMin, setFAttMin] = React.useState('')
  const [fAttMax, setFAttMax] = React.useState('')
  const [fGpaMin, setFGpaMin] = React.useState('')
  const [fGpaMax, setFGpaMax] = React.useState('')
  const [result, setResult] = React.useState(null)
  const [running, setRunning] = React.useState(false)
  const [departments, setDepartments] = React.useState([])
  const [saved, setSaved] = React.useState([])
  const [saveOpen, setSaveOpen] = React.useState(false)
  const [saveForm, setSaveForm] = React.useState({ title: '', description: '' })
  const [savingQ, setSavingQ] = React.useState(false)

  const buildDefinition = React.useCallback(() => {
    const metrics = []
    if (metricCount) metrics.push('COUNT')
    if (metricAvg) metrics.push('AVG')
    const filters = {}
    if (fDept) filters.department = fDept
    if (fAttMin !== '' || fAttMax !== '') filters.attendance_range = [Number(fAttMin || 0), Number(fAttMax || 100)]
    if (fGpaMin !== '' || fGpaMax !== '') filters.gpa_range = [Number(fGpaMin || 0), Number(fGpaMax || 4)]
    return { groupBy: groupBy || null, metrics: metrics.length ? metrics : ['COUNT'], filters }
  }, [groupBy, metricCount, metricAvg, fDept, fAttMin, fAttMax, fGpaMin, fGpaMax])

  const loadSaved = React.useCallback(async () => {
    try { setSaved(await analystService.savedQueries() || []) } catch { /* non-blocking */ }
  }, [])

  React.useEffect(() => {
    loadSaved()
    ;(async () => {
      try {
        const res = await analystService.runQuery({ groupBy: 'department', metrics: ['COUNT'] })
        setDepartments((res.results || []).map((r) => r.group_field).filter(Boolean))
      } catch { /* optional */ }
    })()
  }, [loadSaved])

  const run = async () => {
    setRunning(true)
    try {
      setResult(await analystService.runQuery(buildDefinition()))
    } catch (e) { showToast.error(cleanError(e, 'The exploration query could not be executed.')) }
    finally { setRunning(false) }
  }

  const applySaved = (row) => {
    try {
      const def = typeof row.query_definition === 'string' ? JSON.parse(row.query_definition) : row.query_definition
      setGroupBy(def.groupBy || '')
      setMetricCount((def.metrics || []).includes('COUNT'))
      setMetricAvg((def.metrics || []).includes('AVG'))
      const f = def.filters || {}
      setFDept(f.department || '')
      setFAttMin(f.attendance_range?.[0] ?? ''); setFAttMax(f.attendance_range?.[1] ?? '')
      setFGpaMin(f.gpa_range?.[0] ?? ''); setFGpaMax(f.gpa_range?.[1] ?? '')
      showToast.success(`Loaded saved query “${row.title}”. Press Run to execute.`)
    } catch { showToast.error('That saved query could not be parsed.') }
  }

  const saveQuery = async (event) => {
    event.preventDefault()
    setSavingQ(true)
    try {
      await analystService.saveQuery({ ...saveForm, query_definition: JSON.stringify(buildDefinition()) })
      setSaveOpen(false); setSaveForm({ title: '', description: '' })
      await loadSaved()
      showToast.success('Query saved to your library.')
    } catch (e) { showToast.error(cleanError(e, 'The query could not be saved.')) }
    finally { setSavingQ(false) }
  }

  const rows = result?.results || []
  const hasAvg = metricAvg

  return (
    <PageLayout role={role}>
      <PageHeader title="Data Exploration"
        description="Build safe, structured aggregate queries over recorded student data — no raw SQL. Group, aggregate and filter, then save reusable queries." />

      <SectionCard title="Query builder" actions={<><Button size="sm" variant="secondary" onClick={() => setSaveOpen(true)}>Save query</Button><Button size="sm" onClick={run} disabled={running}>{running ? 'Running…' : 'Run query'}</Button></>}>
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label style={field}>Group by<Select value={groupBy} onChange={(e) => setGroupBy(e.target.value)}>{GROUP_OPTIONS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}</Select></label>
          <div style={{ ...field }}>Metrics
            <div style={{ display: 'flex', gap: '14px', alignItems: 'center', height: '38px' }}>
              <label style={{ display: 'flex', gap: '6px', alignItems: 'center', fontWeight: 500 }}><input type="checkbox" checked={metricCount} onChange={(e) => setMetricCount(e.target.checked)} /> Count</label>
              <label style={{ display: 'flex', gap: '6px', alignItems: 'center', fontWeight: 500 }}><input type="checkbox" checked={metricAvg} onChange={(e) => setMetricAvg(e.target.checked)} /> Averages (GPA, attendance)</label>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'flex-end', marginTop: '14px' }}>
          <label style={field}>Filter · Department<Select value={fDept} onChange={(e) => setFDept(e.target.value)}><option value="">All departments</option>{departments.map((d) => <option key={d} value={d}>{d}</option>)}</Select></label>
          <label style={field}>Attendance % range<div style={{ display: 'flex', gap: '6px' }}><Input type="number" min="0" max="100" placeholder="min" value={fAttMin} onChange={(e) => setFAttMin(e.target.value)} style={{ width: '80px' }} /><Input type="number" min="0" max="100" placeholder="max" value={fAttMax} onChange={(e) => setFAttMax(e.target.value)} style={{ width: '80px' }} /></div></label>
          <label style={field}>GPA range<div style={{ display: 'flex', gap: '6px' }}><Input type="number" min="0" max="4" step="0.1" placeholder="min" value={fGpaMin} onChange={(e) => setFGpaMin(e.target.value)} style={{ width: '80px' }} /><Input type="number" min="0" max="4" step="0.1" placeholder="max" value={fGpaMax} onChange={(e) => setFGpaMax(e.target.value)} style={{ width: '80px' }} /></div></label>
        </div>
      </SectionCard>

      {result && (
        <SectionCard title="Results" actions={<span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{result.performance?.matched_student_records} records matched · {result.performance?.execution_time_ms} ms</span>}>
          {rows.length === 0 ? <div style={{ color: 'var(--text-muted)' }}>No records matched this query.</div> : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-sm)' }}>
                <thead><tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', background: 'var(--bg-hover)' }}>
                  <th style={{ padding: '9px 12px' }}>{groupBy ? GROUP_OPTIONS.find((g) => g.value === groupBy)?.label : 'Group'}</th>
                  <th style={{ padding: '9px 12px' }}>Students</th>
                  {hasAvg && <th style={{ padding: '9px 12px' }}>Avg GPA</th>}
                  {hasAvg && <th style={{ padding: '9px 12px' }}>Avg attendance %</th>}
                </tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                      <td style={{ padding: '9px 12px', fontWeight: 600 }}>{r.group_field || 'All matched students'}</td>
                      <td style={{ padding: '9px 12px', fontVariantNumeric: 'tabular-nums' }}>{r.matched_student_count ?? r.metric_count}</td>
                      {hasAvg && <td style={{ padding: '9px 12px', fontVariantNumeric: 'tabular-nums' }}>{num(r.avg_gpa)}</td>}
                      {hasAvg && <td style={{ padding: '9px 12px', fontVariantNumeric: 'tabular-nums' }}>{num(r.avg_attendance, 1)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      <SectionCard title={`Saved queries (${saved.length})`}>
        {saved.length === 0 ? <div style={{ color: 'var(--text-muted)' }}>No saved queries yet. Build a query above and press “Save query”.</div> : (
          <div style={{ display: 'grid', gap: '10px' }}>
            {saved.map((q) => (
              <div key={q.id} style={{ border: 'var(--border-width) solid var(--border-color)', borderRadius: '10px', padding: '12px 14px', display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                <div><strong>{q.title}</strong><div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{q.description}</div></div>
                <Button size="sm" variant="secondary" onClick={() => applySaved(q)}>Load into builder</Button>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <Modal isOpen={saveOpen} onClose={() => !savingQ && setSaveOpen(false)} title="Save exploration query" maxWidth="480px">
        <form onSubmit={saveQuery} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <FormGroup><FormLabel htmlFor="q-title" required>Title</FormLabel><Input id="q-title" required minLength={3} maxLength={120} value={saveForm.title} onChange={(e) => setSaveForm((c) => ({ ...c, title: e.target.value }))} placeholder="e.g. Low-attendance CS students" /></FormGroup>
          <FormGroup><FormLabel htmlFor="q-desc">Description</FormLabel><Input id="q-desc" maxLength={255} value={saveForm.description} onChange={(e) => setSaveForm((c) => ({ ...c, description: e.target.value }))} placeholder="What this query answers" /></FormGroup>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}><Button type="button" variant="secondary" onClick={() => setSaveOpen(false)} disabled={savingQ}>Cancel</Button><Button type="submit" disabled={savingQ}>{savingQ ? 'Saving…' : 'Save query'}</Button></div>
        </form>
      </Modal>
    </PageLayout>
  )
}

export default DataExploration
