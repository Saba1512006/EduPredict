import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  IconActivity,
  IconAlertTriangle,
  IconBook,
  IconBrain,
  IconCalendarCheck,
  IconCloud,
  IconDatabase,
  IconDeviceLaptop,
  IconGitBranch,
  IconRefresh,
  IconSchool,
  IconTarget,
  IconUserCheck,
  IconUsers
} from '@tabler/icons-react'
import PageLayout from '../layout/PageLayout'
import PageHeader from '../layout/PageHeader'
import SectionCard from '../layout/SectionCard'
import Button from '../ui/Button'
import showToast from '../ui/Toast'
import StatusBadge from '../data/StatusBadge'
import Modal from '../ui/Modal'
import dashboardService from '../../services/dashboardService'
import { realtimeService } from '../../services/realtimeService'
import { useAuth } from '../../hooks/useAuth'
import {
  AttendanceChart,
  CohortAttendanceChart,
  DatasetQualityChart,
  EngagementChart,
  FeatureImportanceChart,
  ModelMetricsChart,
  PipelineStatusChart,
  PredictionTrendChart,
  RiskDonut,
  StudentPerformanceChart,
  UsersByRoleChart
} from './DashboardCharts'
import './RoleDashboard.css'

const copy = {
  admin: {
    layoutRole: 'admin',
    title: 'Administrator Operations Dashboard',
    description: 'Verified platform, data pipeline, model, prediction, alert, audit, and service facts.'
  },
  teacher: {
    layoutRole: 'teacher',
    title: 'Instructor Dashboard',
    description: 'Records for students currently assigned to your classes, including support alerts and interventions.'
  },
  student: {
    layoutRole: 'student',
    title: 'Your Academic Dashboard',
    description: 'Your linked academic, attendance, engagement, notification, and decision-support records.'
  },
  analyst: {
    layoutRole: 'analyst',
    title: 'Data and Model Operations Dashboard',
    description: 'Recorded dataset quality, pipelines, storage, model evidence, and prediction analytics.'
  }
}

function present(value, suffix = '') {
  if (value === null || value === undefined || value === '') return 'Not recorded'
  return `${value}${suffix}`
}

function percent(value) {
  return value === null || value === undefined ? 'Not recorded' : `${Number(value).toFixed(1)}%`
}

function when(value) {
  if (!value) return 'Not recorded'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

function Metric({ label, value, note, tone = 'primary', icon: Icon = IconActivity, onClick }) {
  const Element = onClick ? 'button' : 'article'
  return (
    <Element
      className={`role-dashboard__metric role-dashboard__metric--${tone}${onClick ? ' role-dashboard__metric--interactive' : ''}`}
      {...(onClick ? { type: 'button', onClick, 'aria-label': `Open ${label} details` } : {})}
    >
      <div className="role-dashboard__metric-heading">
        <span>{label}</span>
        <i aria-hidden="true"><Icon size={19} stroke={1.8} /></i>
      </div>
      <strong>{value}</strong>
      <small>{note}{onClick ? ' · Open details' : ''}</small>
    </Element>
  )
}

function sourceLabel(row) {
  const source = String(row?.source_type || '').trim()
  if (source) return source.replaceAll('_', ' ').toUpperCase()
  const extension = String(row?.original_filename || row?.name || '').split('.').pop()
  return extension && extension !== row?.name ? extension.toUpperCase() : 'Not recorded'
}

function isWithinDays(value, days) {
  if (days === 'all') return true
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return false
  return parsed.getTime() >= Date.now() - Number(days) * 86_400_000
}

function groupedStatuses(rows = []) {
  return rows.reduce((groups, row) => {
    const status = String(row.status || 'not_recorded').toLowerCase().replaceAll(' ', '_')
    groups[status] = (groups[status] || 0) + 1
    return groups
  }, {})
}

function lifecycleSummary(groups = {}) {
  const completed = Number(groups.completed || 0)
  const running = Number(groups.running || groups.validating || 0)
  const failed = Object.entries(groups).reduce((total, [status, count]) => total + (status.includes('fail') ? Number(count) : 0), 0)
  return `${completed} completed · ${running} running · ${failed} failed`
}

function LifecycleIndicator({ status }) {
  const normalized = String(status || 'not_recorded').toLowerCase()
  const running = ['running', 'validating', 'processing'].includes(normalized)
  const finished = ['completed', 'validated', 'stored'].includes(normalized)
  const failed = normalized.includes('fail') || normalized === 'cancelled'
  const finalLabel = failed ? 'Failed' : 'Finished'
  return (
    <div className="role-dashboard__lifecycle" aria-label={`Lifecycle state: ${normalized}. Exact progress percentage is not reported.`}>
      <div>
        <span className="is-complete">Queued</span>
        <span className={running ? 'is-current' : (finished || failed ? 'is-complete' : '')}>Running</span>
        <span className={failed ? 'is-failed' : (finished ? 'is-complete' : '')}>{finalLabel}</span>
      </div>
      <small>Exact percentage not reported</small>
    </div>
  )
}

function auditScope(row) {
  const text = `${row?.action_type || ''} ${row?.description || ''}`.toLowerCase()
  if (/(dataset|ingestion|storage|csv)/.test(text)) return 'Dataset / storage'
  if (/(prediction|alert|model|training|mapreduce)/.test(text)) return 'Analytics pipeline'
  if (/(user|account|profile|login|role)/.test(text)) return 'User account'
  if (/(attendance|grade|course|student)/.test(text)) return 'Academic record'
  return 'Platform'
}

function Empty({ children = 'No recorded items are available.' }) {
  return <p className="role-dashboard__empty">{children}</p>
}

function ErrorMessageCell({ message }) {
  const [isOpen, setIsOpen] = useState(false)

  if (!message) return <span style={{ color: 'var(--text-muted)' }}>None</span>

  // Truncate to first 60 characters or first line
  const firstLine = message.split('\n')[0]
  const isLong = message.length > 60 || message.includes('\n')
  const displayMessage = isLong 
    ? (firstLine.length > 57 ? `${firstLine.substring(0, 57)}...` : `${firstLine}...`)
    : message

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxWidth: '240px' }}>
        <span 
          style={{ 
            fontSize: 'var(--fs-xs)', 
            color: '#e63946', 
            overflowWrap: 'anywhere', 
            wordBreak: 'break-word',
            lineHeight: '1.4'
          }}
          title={isLong ? undefined : message}
        >
          {displayMessage}
        </span>
        {isLong && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setIsOpen(true)
            }}
            style={{
              alignSelf: 'flex-start',
              background: 'none',
              border: 'none',
              color: 'var(--primary)',
              fontSize: '11px',
              fontWeight: '600',
              cursor: 'pointer',
              padding: 0,
              textDecoration: 'underline',
              marginTop: '2px'
            }}
          >
            Show full log
          </button>
        )}
      </div>

      {isOpen && (
        <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Detailed Log / Error" maxWidth="650px">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
              Below is the recorded system output or stack trace.
            </div>
            <pre style={{
              background: 'var(--bg-hover)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '12px',
              maxHeight: '380px',
              overflowY: 'auto',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-all',
              fontFamily: 'monospace',
              fontSize: '12px',
              color: 'var(--text-primary)',
              margin: 0
            }}>
              {message}
            </pre>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '4px' }}>
              <Button size="sm" onClick={() => setIsOpen(false)}>Close</Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}

function SimpleTable({ columns, rows, empty }) {
  if (!rows?.length) return <Empty>{empty}</Empty>
  return (
    <div className="role-dashboard__table-wrap">
      <table className="role-dashboard__table">
        <thead><tr>{columns.map(column => <th key={column.key}>{column.label}</th>)}</tr></thead>
        <tbody>{rows.map((row, index) => (
          <tr key={row.id || row.job_key || row.job_id || row.prediction_key || row.student_id || index}>
            {columns.map(column => <td key={column.key}>{column.render ? column.render(row) : present(row[column.key])}</td>)}
          </tr>
        ))}</tbody>
      </table>
    </div>
  )
}

function ModelEvidence({ model }) {
  if (!model) return <Empty>No active checksum-verified model is available.</Empty>
  const metrics = model.metrics || {}
  return (
    <div className="role-dashboard__model">
      <div><span>Version</span><strong>{model.version}</strong></div>
      <div><span>Algorithm</span><strong>{present(model.algorithm)}</strong></div>
      <div><span>Accuracy</span><strong>{percent(metrics.accuracy * 100)}</strong></div>
      <div><span>Precision</span><strong>{percent(metrics.precision * 100)}</strong></div>
      <div><span>Recall</span><strong>{percent(metrics.recall * 100)}</strong></div>
      <div><span>F1</span><strong>{percent(metrics.f1_score * 100)}</strong></div>
      <p>Train rows: {present(model.train_rows)} · Test rows: {present(model.test_rows)} · Trained: {when(model.trained_at)}</p>
    </div>
  )
}

function AdminDashboard({ data, navigate }) {
  const counts = data.counts
  const [days, setDays] = useState('all')
  const [source, setSource] = useState('all')
  const [risk, setRisk] = useState('all')
  const [course, setCourse] = useState('all')

  const datasets = data.datasets || []
  const ingestionJobs = data.ingestion_jobs || []
  const mapreduceJobs = data.mapreduce_jobs || []
  const trainingJobs = data.training_jobs || []
  const predictions = data.prediction_details || []
  const alerts = data.alerts || []
  const audits = data.audit_activity || []

  const sources = useMemo(() => [...new Set(datasets.map(sourceLabel).filter(value => value !== 'Not recorded'))].sort(), [datasets])
  const courses = useMemo(() => [...new Set([...predictions, ...alerts].map(row => row.course).filter(Boolean))].sort(), [predictions, alerts])
  const dateMatches = useCallback(row => isWithinDays(row.created_at || row.queued_at || row.timestamp, days), [days])
  const sourceMatches = useCallback(row => source === 'all' || sourceLabel(row) === source, [source])
  const riskMatches = useCallback(row => risk === 'all' || String(row.risk_level || row.severity).toLowerCase() === risk, [risk])
  const courseMatches = useCallback(row => course === 'all' || row.course === course, [course])

  const filteredDatasets = datasets.filter(row => dateMatches(row) && sourceMatches(row))
  const filteredIngestion = ingestionJobs.filter(row => dateMatches(row) && sourceMatches(row))
  const filteredMapReduce = mapreduceJobs.filter(dateMatches)
  const filteredTraining = trainingJobs.filter(dateMatches)
  const filteredPredictions = predictions.filter(row => dateMatches(row) && riskMatches(row) && courseMatches(row))
  const filteredAlerts = alerts.filter(row => dateMatches(row) && riskMatches(row) && courseMatches(row))
  const filteredAudits = audits.filter(dateMatches)

  const filteredRiskDistribution = useMemo(() => {
    if (!predictions.length) return data.risk_distribution
    return filteredPredictions.reduce((result, row) => {
      const label = ['Low', 'Medium', 'High'].find(item => item.toLowerCase() === String(row.risk_level).toLowerCase())
      if (label) result[label] += 1
      return result
    }, { Low: 0, Medium: 0, High: 0 })
  }, [data.risk_distribution, filteredPredictions, predictions.length])

  const filteredPipelineGroups = {
    Ingestion: groupedStatuses(filteredIngestion),
    MapReduce: groupedStatuses(filteredMapReduce),
    Training: groupedStatuses(filteredTraining),
    Alerts: groupedStatuses(filteredAlerts)
  }

  const copyGuidePath = async () => {
    try {
      await navigator.clipboard.writeText('docs/DEMO_GUIDE.md')
      showToast.success('Practical guide path copied.')
    } catch {
      showToast.error('Guide path could not be copied. Open docs/DEMO_GUIDE.md in the project folder.')
    }
  }

  return <>
    <div className="role-dashboard__filters" aria-label="Dashboard filters">
      <div><strong>Explore recorded data</strong><span>Filters change the charts and detail tables below; headline cards remain all-time totals.</span></div>
      <label>Time range<select value={days} onChange={event => setDays(event.target.value)}><option value="all">All recorded</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></label>
      <label>Dataset source<select value={source} onChange={event => setSource(event.target.value)}><option value="all">All sources</option>{sources.map(item => <option key={item}>{item}</option>)}</select></label>
      <label>Course / department<select value={course} onChange={event => setCourse(event.target.value)}><option value="all">All groups</option>{courses.map(item => <option key={item}>{item}</option>)}</select></label>
      <label>Risk level<select value={risk} onChange={event => setRisk(event.target.value)}><option value="all">All levels</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label>
    </div>

    <div className="role-dashboard__metrics">
      <Metric label="Active users" value={counts.users} note="Database accounts" icon={IconUsers} onClick={() => navigate('/admin/users')} />
      <Metric label="Students" value={counts.students} note="Persisted student profiles" tone="student" icon={IconSchool} onClick={() => navigate('/admin/users/students')} />
      <Metric label="Datasets" value={counts.datasets} note={`${counts.ingestion_jobs} ingestion jobs`} tone="analyst" icon={IconDatabase} onClick={() => navigate('/admin/datasets')} />
      <Metric label="Predictions" value={counts.predictions} note={`${counts.unresolved_alerts} unresolved alerts`} tone="warning" icon={IconTarget} onClick={() => navigate('/admin/predictions')} />
      <Metric label="MapReduce jobs" value={counts.mapreduce_jobs} note={lifecycleSummary(data.mapreduce_statuses)} icon={IconGitBranch} onClick={() => navigate('/admin/mapreduce')} />
      <Metric label="Training jobs" value={counts.training_jobs} note={lifecycleSummary(data.training_statuses)} tone="teacher" icon={IconBrain} onClick={() => navigate('/admin/training')} />
    </div>

    <div className="role-dashboard__analytics-grid">
      <SectionCard title="Operations lifecycle" className="role-dashboard__panel role-dashboard__panel--8" actions={<Button size="sm" variant="secondary" onClick={() => navigate('/admin/mapreduce')}>Open jobs</Button>}>
        <PipelineStatusChart groups={filteredPipelineGroups} />
      </SectionCard>
      <SectionCard title="Prediction risk profile" className="role-dashboard__panel role-dashboard__panel--4" actions={<Button size="sm" variant="secondary" onClick={() => navigate('/admin/predictions')}>Drill down</Button>}>
        <RiskDonut values={filteredRiskDistribution} />
      </SectionCard>
      <SectionCard title="Users by role" className="role-dashboard__panel role-dashboard__panel--4" actions={<Button size="sm" variant="secondary" onClick={() => navigate('/admin/users')}>Manage users</Button>}>
        <UsersByRoleChart values={data.users_by_role} />
      </SectionCard>
      <SectionCard title="Dataset quality by source" className="role-dashboard__panel role-dashboard__panel--8" actions={<Button size="sm" variant="secondary" onClick={() => navigate('/admin/datasets')}>Open ingestion</Button>}>
        <DatasetQualityChart datasets={filteredDatasets} />
      </SectionCard>
      <SectionCard title="System health" className="role-dashboard__panel role-dashboard__panel--5">
        <div className="role-dashboard__health">
          {Object.entries(data.system_health).map(([key, item]) => (
            <div key={key}><StatusBadge status={item.status || item.effective_mode} /><span>{item.display_name}</span><small>{item.error || item.reason || 'No service warning is recorded.'}</small></div>
          ))}
        </div>
      </SectionCard>
      <SectionCard title="Active model performance" className="role-dashboard__panel role-dashboard__panel--7" actions={<Button size="sm" variant="secondary" onClick={() => navigate('/admin/training')}>Model versions</Button>}>
        <ModelMetricsChart model={data.active_model} />
        <ModelEvidence model={data.active_model} />
      </SectionCard>
    </div>

    <SectionCard title="Dataset ingestion details" actions={<Button size="sm" variant="secondary" onClick={() => navigate('/admin/datasets')}>Full dataset history</Button>}>
      <SimpleTable rows={filteredDatasets} empty="No datasets match the selected filters." columns={[
        { key: 'name', label: 'Dataset' }, { key: 'source_type', label: 'Source / format', render: sourceLabel },
        { key: 'original_filename', label: 'Original file' }, { key: 'uploader_email', label: 'Uploaded by' },
        { key: 'rows', label: 'Valid / total', render: row => `${row.valid_rows} / ${row.total_rows}` },
        { key: 'status', label: 'Ingestion', render: row => <StatusBadge status={row.status} /> },
        { key: 'storage_status', label: 'Storage', render: row => <StatusBadge status={row.storage_status} /> },
        { key: 'created_at', label: 'Uploaded', render: row => when(row.created_at) }
      ]} />
      <p className="role-dashboard__table-note">Only actually recorded source types are shown. The verified ingestion workflow currently accepts CSV; Excel or direct LMS connectors are not implied.</p>
    </SectionCard>

    <div className="role-dashboard__grid role-dashboard__grid--jobs">
      <SectionCard title="MapReduce job monitoring" actions={<Button size="sm" variant="secondary" onClick={() => navigate('/admin/mapreduce')}>Open logs</Button>}>
        <SimpleTable rows={filteredMapReduce} empty="No MapReduce jobs match the selected time range." columns={[
          { key: 'job_id', label: 'Job' }, { key: 'dataset_name', label: 'Dataset' },
          { key: 'status', label: 'Lifecycle', render: row => <><StatusBadge status={row.status} /><LifecycleIndicator status={row.status} /></> },
          { key: 'execution_mode', label: 'Mode' }, { key: 'records', label: 'Input / output', render: row => `${row.input_record_count} / ${row.output_record_count}` },
          { key: 'started_at', label: 'Started', render: row => when(row.started_at) }, { key: 'completed_at', label: 'Ended', render: row => when(row.completed_at) },
          { key: 'error_message', label: 'Error / warning', render: row => <ErrorMessageCell message={row.error_message} /> }
        ]} />
      </SectionCard>
      <SectionCard title="Model-training job monitoring" actions={<Button size="sm" variant="secondary" onClick={() => navigate('/admin/training')}>Open training</Button>}>
        <SimpleTable rows={filteredTraining} empty="No training jobs match the selected time range." columns={[
          { key: 'job_key', label: 'Job' }, { key: 'dataset_name', label: 'Dataset' },
          { key: 'status', label: 'Lifecycle', render: row => <><StatusBadge status={row.status} /><LifecycleIndicator status={row.status} /></> },
          { key: 'algorithm', label: 'Algorithm' }, { key: 'row_count', label: 'Rows' },
          { key: 'started_at', label: 'Started', render: row => when(row.started_at) }, { key: 'completed_at', label: 'Ended', render: row => when(row.completed_at) },
          { key: 'error_message', label: 'Error / warning', render: row => <ErrorMessageCell message={row.error_message} /> }
        ]} />
      </SectionCard>
    </div>

    <SectionCard title="Prediction drill-down" actions={<Button size="sm" variant="secondary" onClick={() => navigate('/admin/predictions')}>Prediction history and export</Button>}>
      <SimpleTable rows={filteredPredictions} empty="No latest predictions match the selected filters." columns={[
        { key: 'student_name', label: 'Student' }, { key: 'student_id', label: 'ID' }, { key: 'course', label: 'Course / department' },
        { key: 'risk_level', label: 'Risk', render: row => <StatusBadge status={row.risk_level} /> },
        { key: 'risk_score', label: 'Risk score', render: row => percent(row.risk_score) },
        { key: 'dropout_probability', label: 'Dropout probability', render: row => percent(Number(row.dropout_probability) * 100) },
        { key: 'model_version', label: 'Model' }, { key: 'created_at', label: 'Predicted', render: row => when(row.created_at) }
      ]} />
    </SectionCard>

    <SectionCard title="Alert and notification details" actions={<Button size="sm" variant="secondary" onClick={() => navigate('/admin/predictions')}>Resolve alerts</Button>}>
      <SimpleTable rows={filteredAlerts} empty="No alerts match the selected filters." columns={[
        { key: 'severity', label: 'Severity', render: row => <StatusBadge status={row.severity} /> },
        { key: 'student_name', label: 'Student' }, { key: 'course', label: 'Course / department' },
        { key: 'reason', label: 'Recorded reason' }, { key: 'status', label: 'Status', render: row => <StatusBadge status={row.status} /> },
        { key: 'recipient_role', label: 'Recipient' }, { key: 'created_at', label: 'Created', render: row => when(row.created_at) }
      ]} />
    </SectionCard>

    <SectionCard title="Detailed audit trail">
      <SimpleTable rows={filteredAudits} empty="No audit activity matches the selected time range." columns={[
        { key: 'timestamp', label: 'Time', render: row => when(row.timestamp) }, { key: 'user_email', label: 'Actor' },
        { key: 'action_type', label: 'Action' }, { key: 'scope', label: 'Affected scope (derived)', render: auditScope },
        { key: 'record_status', label: 'Audit status', render: () => <StatusBadge status="recorded" /> },
        { key: 'description', label: 'Recorded notes' }
      ]} />
    </SectionCard>

    <SectionCard title="Help and documentation">
      <div className="role-dashboard__quick-links">
        <a href="/#documentation" target="_blank" rel="noreferrer"><strong>User and architecture guide</strong><span>Open public documentation overview</span></a>
        <button type="button" onClick={() => navigate('/admin/datasets')}><strong>Dataset requirements</strong><span>Columns, validation and ingestion history</span></button>
        <button type="button" onClick={() => navigate('/admin/predictions')}><strong>Prediction evidence</strong><span>History, risk details, alerts and CSV export</span></button>
        <button type="button" onClick={copyGuidePath}><strong>Practical demo guide</strong><span>Copy docs/DEMO_GUIDE.md path</span></button>
      </div>
      <p className="role-dashboard__table-note">No video-demo artifact is bundled, so the dashboard does not present a fake video link.</p>
    </SectionCard>
  </>
}

function TeacherDashboard({ data, navigate }) {
  const counts = data.counts
  return <>
    <div className="role-dashboard__metrics role-dashboard__metrics--five">
      <Metric label="Assigned classes" value={counts.classes} note="Database assignments" tone="teacher" icon={IconBook} />
      <Metric label="Authorized students" value={counts.authorized_students} note="Unique current assignment scope" tone="student" icon={IconUserCheck} />
      <Metric label="Recorded attendance" value={percent(data.attendance.average_percentage)} note={`${data.attendance.recorded_sessions} session records`} icon={IconCalendarCheck} />
      <Metric label="Average LMS logins" value={present(data.engagement.average_lms_logins)} note={`Study hours: ${present(data.engagement.average_study_hours)}`} tone="analyst" icon={IconDeviceLaptop} />
      <Metric label="High-risk results" value={counts.high_risk_students} note={`${counts.unresolved_alerts} unresolved assigned alerts`} tone="warning" icon={IconAlertTriangle} />
    </div>

    <div className="role-dashboard__analytics-grid">
      <SectionCard title="Cohort attendance overview" className="role-dashboard__panel role-dashboard__panel--6">
        <CohortAttendanceChart students={data.students} />
      </SectionCard>
      <SectionCard title="Assigned-student risk" className="role-dashboard__panel role-dashboard__panel--3">
        <RiskDonut values={data.risk_distribution} label="Students" />
      </SectionCard>
      <SectionCard title="Session outcomes" className="role-dashboard__panel role-dashboard__panel--3">
        <AttendanceChart attendance={data.attendance} />
      </SectionCard>
    </div>
    <SectionCard title="Students with current high-risk results">
      <SimpleTable rows={data.high_risk_students} empty="No current high-risk model results are visible for assigned students." columns={[
        { key: 'student_name', label: 'Student' }, { key: 'student_id', label: 'ID' },
        { key: 'risk_score', label: 'Risk score', render: row => percent(row.risk_score) }, { key: 'model_version', label: 'Model' },
        { key: 'created_at', label: 'Recorded', render: row => when(row.created_at) }
      ]} />
      <Button size="sm" variant="secondary" onClick={() => navigate('/teacher/insights')}>Review predictions and alerts</Button>
    </SectionCard>
    <SectionCard title="Authorized student records">
      <SimpleTable rows={data.students} empty="No students are assigned to this teacher account." columns={[
        { key: 'name', label: 'Student' }, { key: 'student_id', label: 'ID' }, { key: 'department', label: 'Department' },
        { key: 'attendance', label: 'Attendance', render: row => percent(row.attendance) }, { key: 'gpa', label: 'GPA' },
        { key: 'lms_logins', label: 'LMS logins' }
      ]} />
    </SectionCard>
    <div className="role-dashboard__grid">
      <SectionCard title="Support alerts">
        <SimpleTable rows={data.alerts} empty="No assigned support alerts are recorded." columns={[
          { key: 'student_name', label: 'Student' }, { key: 'severity', label: 'Severity', render: row => <StatusBadge status={row.severity} /> },
          { key: 'status', label: 'Status' }, { key: 'created_at', label: 'Created', render: row => when(row.created_at) }
        ]} />
      </SectionCard>
      <SectionCard title="Intervention and resolution notes">
        <SimpleTable rows={data.interventions} empty="No interventions have been logged for assigned students." columns={[
          { key: 'student_id', label: 'Student' }, { key: 'action_type', label: 'Action' }, { key: 'notes', label: 'Notes' },
          { key: 'outcome', label: 'Outcome' }, { key: 'logged_at', label: 'Logged', render: row => when(row.logged_at) }
        ]} />
      </SectionCard>
    </div>
  </>
}

function StudentDashboard({ data, navigate }) {
  const prediction = data.latest_prediction
  return <>
    <div className="role-dashboard__sensitive-note">These records support conversations with your teachers and advisors. Model output does not determine your academic standing or future outcome.</div>
    <div className="role-dashboard__metrics role-dashboard__metrics--five">
      <Metric label="Student" value={data.profile.name} note={data.profile.student_id} tone="student" icon={IconSchool} />
      <Metric label="Recorded GPA" value={present(data.academic_summary.gpa)} note={`${data.academic_summary.enrollments} enrollments`} icon={IconBook} />
      <Metric label="Recorded attendance" value={percent(data.attendance.recorded_percentage)} note={`${data.attendance.session_records} session records`} tone="teacher" icon={IconCalendarCheck} />
      <Metric label="LMS logins" value={present(data.engagement.profile_lms_logins)} note={`Study hours: ${present(data.engagement.profile_study_hours)}`} tone="analyst" icon={IconDeviceLaptop} />
      <Metric label="Latest support indicator" value={prediction?.risk_level || 'Not recorded'} note={prediction ? `${percent(prediction.risk_score)} · model ${prediction.model_version}` : 'No verified prediction'} tone="warning" />
    </div>
    <div className="role-dashboard__analytics-grid">
      <SectionCard title="Course performance" className="role-dashboard__panel role-dashboard__panel--6">
        <StudentPerformanceChart enrollments={data.enrollments} academicRecords={data.academic_records} />
      </SectionCard>
      <SectionCard title="Attendance outcomes" className="role-dashboard__panel role-dashboard__panel--3">
        <AttendanceChart attendance={data.attendance} />
      </SectionCard>
      <SectionCard title="LMS engagement" className="role-dashboard__panel role-dashboard__panel--3">
        <EngagementChart engagement={data.engagement} />
      </SectionCard>
      <SectionCard title="Support indicator history" className="role-dashboard__panel role-dashboard__panel--12">
        <PredictionTrendChart predictions={data.prediction_history} />
      </SectionCard>
    </div>
    <div className="role-dashboard__grid">
      <SectionCard title="Practical next steps">
        <ul className="role-dashboard__recommendations">{data.recommendations.map(item => <li key={item}>{item}</li>)}</ul>
      </SectionCard>
      <SectionCard title="Latest model information">
        {prediction ? <div className="role-dashboard__model role-dashboard__model--prediction">
          <div><span>Support level</span><strong>{prediction.risk_level}</strong></div>
          <div><span>Dropout probability</span><strong>{percent(prediction.dropout_probability * 100)}</strong></div>
          <div><span>Retention probability</span><strong>{percent(prediction.retention_probability * 100)}</strong></div>
          <div><span>Model</span><strong>{prediction.model_version}</strong></div>
          <p>{prediction.disclaimer}</p>
        </div> : <Empty>No verified prediction is available for your linked profile.</Empty>}
        <Button size="sm" variant="secondary" onClick={() => navigate('/student/insights')}>Open your prediction history</Button>
      </SectionCard>
    </div>
    <SectionCard title="Academic and enrollment records">
      <SimpleTable rows={data.enrollments} empty="No course enrollments are recorded." columns={[
        { key: 'course_code', label: 'Course' }, { key: 'course_name', label: 'Name' }, { key: 'semester_id', label: 'Term' },
        { key: 'marks_obtained', label: 'Marks' }, { key: 'grade', label: 'Grade' }, { key: 'status', label: 'Status' }
      ]} />
    </SectionCard>
    <div className="role-dashboard__grid">
      <SectionCard title="Personal notifications">
        <SimpleTable rows={data.notifications} empty="No personal notifications are recorded." columns={[
          { key: 'title', label: 'Title' }, { key: 'body', label: 'Message' }, { key: 'created_at', label: 'Created', render: row => when(row.created_at) }
        ]} />
      </SectionCard>
      <SectionCard title="Academic-support alerts">
        <SimpleTable rows={data.alerts} empty="No personal support alerts are recorded." columns={[
          { key: 'severity', label: 'Level', render: row => <StatusBadge status={row.severity} /> }, { key: 'status', label: 'Status' },
          { key: 'reason', label: 'Recorded reason' }, { key: 'created_at', label: 'Created', render: row => when(row.created_at) }
        ]} />
      </SectionCard>
    </div>
  </>
}

function AnalystDashboard({ data, navigate }) {
  const quality = data.dataset_quality
  return <>
    <div className="role-dashboard__metrics">
      <Metric label="Datasets" value={quality.datasets} note={`${quality.total_rows} parsed rows`} tone="analyst" icon={IconDatabase} />
      <Metric label="Valid rows" value={quality.valid_rows} note={`Rate: ${percent(quality.valid_rate)}`} tone="student" icon={IconUserCheck} />
      <Metric label="Invalid / duplicate" value={`${quality.invalid_rows} / ${quality.duplicate_rows}`} note="Backend validation counts" tone="warning" icon={IconAlertTriangle} />
      <Metric label="Storage" value={data.storage.display_name} note={data.storage.status} icon={IconCloud} />
      <Metric label="MapReduce mode" value={data.mapreduce_runtime.display_name} note={data.mapreduce_runtime.effective_mode} tone="teacher" icon={IconGitBranch} />
      <Metric label="Predictions" value={data.predictions.total} note={`${data.predictions.high_risk_students.length} current high-risk students`} tone="warning" icon={IconTarget} />
    </div>

    <div className="role-dashboard__analytics-grid">
      <SectionCard title="Dataset validation quality" className="role-dashboard__panel role-dashboard__panel--8">
        <DatasetQualityChart datasets={data.datasets} />
      </SectionCard>
      <SectionCard title="Prediction risk profile" className="role-dashboard__panel role-dashboard__panel--4">
        <RiskDonut values={data.predictions.risk_distribution} />
      </SectionCard>
      <SectionCard title="Held-out model metrics" className="role-dashboard__panel role-dashboard__panel--6">
        <ModelMetricsChart model={data.active_model} />
        <ModelEvidence model={data.active_model} />
      </SectionCard>
      <SectionCard title="Feature importance" className="role-dashboard__panel role-dashboard__panel--6">
        <FeatureImportanceChart values={data.active_model?.feature_importance} />
      </SectionCard>
      <SectionCard title="Pipeline job lifecycle" className="role-dashboard__panel role-dashboard__panel--8">
        <PipelineStatusChart groups={{ Ingestion: data.ingestion_statuses, MapReduce: data.mapreduce_statuses, Training: data.training_statuses }} />
      </SectionCard>
      <SectionCard title="Available authenticated exports" className="role-dashboard__panel role-dashboard__panel--4">
        {data.exports.map(item => <div className="role-dashboard__export" key={item.label}><strong>{item.label}</strong><code>{item.path || item.path_template}</code></div>)}
        <Button size="sm" variant="secondary" onClick={() => navigate('/analyst/export')}>Open export tools</Button>
      </SectionCard>
    </div>
    <SectionCard title="Dataset and ingestion quality history">
      <SimpleTable rows={data.datasets} empty="No datasets are recorded." columns={[
        { key: 'name', label: 'Dataset' }, { key: 'status', label: 'Status', render: row => <StatusBadge status={row.status} /> },
        { key: 'valid_rows', label: 'Valid' }, { key: 'invalid_rows', label: 'Invalid' }, { key: 'duplicate_rows', label: 'Duplicates' },
        { key: 'storage_status', label: 'Storage', render: row => <StatusBadge status={row.storage_status} /> }
      ]} />
    </SectionCard>
    <SectionCard title="MapReduce job history">
      <SimpleTable rows={data.mapreduce_jobs} empty="No MapReduce jobs are recorded." columns={[
        { key: 'job_id', label: 'Job' }, { key: 'status', label: 'Status', render: row => <StatusBadge status={row.status} /> },
        { key: 'execution_mode', label: 'Mode' }, { key: 'input_record_count', label: 'Input' }, { key: 'output_record_count', label: 'Output' },
        { key: 'completed_at', label: 'Completed', render: row => when(row.completed_at) }
      ]} />
    </SectionCard>
  </>
}

export default function RoleDashboard({ role }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const inFlight = useRef(false)
  const settings = copy[role]

  const load = useCallback(async (quiet = false, notify = false) => {
    if (inFlight.current) return
    inFlight.current = true
    if (!quiet) setLoading(true)
    try {
      const response = await dashboardService.getDashboard(role || user?.role)
      setData(response.data)
      setError(null)
      if (notify) showToast.success('Recorded dashboard facts refreshed successfully.')
    } catch (requestError) {
      const message = requestError.response?.data?.error?.message || 'Dashboard facts are unavailable.'
      setError({ status: requestError.response?.status, message })
      if (notify) showToast.error(message)
    } finally {
      inFlight.current = false
      if (!quiet) setLoading(false)
    }
  }, [role, user?.role])

  useEffect(() => {
    load()
    const refreshTimer = setInterval(() => load(true), 30_000)
    const unsubscribe = realtimeService.subscribe(() => load(true))
    return () => { clearInterval(refreshTimer); unsubscribe() }
  }, [load])

  return (
    <PageLayout role={settings.layoutRole}>
      <PageHeader title={settings.title} description={settings.description} actions={
        <Button size="sm" onClick={() => load(false, true)} disabled={loading}>
          <IconRefresh size={17} className={loading ? 'role-dashboard__spin' : ''} />
          Refresh recorded facts
        </Button>
      } />
      <div className="role-dashboard__update">
        <div><i aria-hidden="true" /><strong>Recorded data</strong><span>Controlled polling refreshes this view every 30 seconds.</span></div>
        <time>{when(data?.generated_at)}</time>
      </div>
      {loading && !data && <div className="role-dashboard__state">Loading recorded dashboard facts…</div>}
      {error && !data && <div className="role-dashboard__state role-dashboard__state--error"><strong>{error.status === 403 ? 'Permission denied' : 'Dashboard unavailable'}</strong><span>{error.message}</span><Button size="sm" onClick={() => load()}>Retry</Button></div>}
      {data && role === 'admin' && <AdminDashboard data={data} navigate={navigate} />}
      {data && role === 'teacher' && <TeacherDashboard data={data} navigate={navigate} />}
      {data && role === 'student' && <StudentDashboard data={data} navigate={navigate} />}
      {data && role === 'analyst' && <AnalystDashboard data={data} navigate={navigate} />}
      {error && data && <div className="role-dashboard__stale">Refresh failed; the last successful recorded snapshot remains visible.</div>}
    </PageLayout>
  )
}
