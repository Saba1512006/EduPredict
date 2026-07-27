import React from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'

const palette = {
  primary: '#1D9E75',
  blue: '#378ADD',
  purple: '#7F77DD',
  amber: '#BA7517',
  red: '#D85A30',
  slate: '#64748B',
  pale: '#CBD5E1'
}

const riskColors = {
  Low: palette.primary,
  Medium: palette.amber,
  High: palette.red
}

function EmptyChart({ children }) {
  return (
    <div className="role-dashboard__chart-empty">
      <span aria-hidden="true">⌁</span>
      <p>{children}</p>
    </div>
  )
}

function ChartTooltip({ active, payload, label, suffix = '' }) {
  if (!active || !payload?.length) return null
  return (
    <div className="role-dashboard__chart-tooltip">
      {label !== undefined && <strong>{label}</strong>}
      {payload.map((item) => (
        <span key={`${item.dataKey}-${item.name}`}>
          <i style={{ background: item.color || item.fill }} />
          {item.name}: {Number(item.value).toLocaleString()}{suffix}
        </span>
      ))}
    </div>
  )
}

function CenterLabel({ viewBox, total, label }) {
  const { cx, cy } = viewBox || {}
  if (cx === undefined || cy === undefined) return null
  return (
    <g>
      <text x={cx} y={cy - 3} textAnchor="middle" className="role-dashboard__donut-total">{total}</text>
      <text x={cx} y={cy + 18} textAnchor="middle" className="role-dashboard__donut-label">{label}</text>
    </g>
  )
}

export function RiskDonut({ values = {}, label = 'Predictions' }) {
  const data = ['Low', 'Medium', 'High'].map((name) => ({ name, value: Number(values[name] || 0) }))
  const total = data.reduce((sum, item) => sum + item.value, 0)
  if (!total) return <EmptyChart>No persisted prediction results are available.</EmptyChart>

  return (
    <div className="role-dashboard__chart role-dashboard__chart--donut" role="img" aria-label={`Risk distribution from ${total} recorded predictions`}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="45%"
            innerRadius={62}
            outerRadius={88}
            paddingAngle={3}
            stroke="none"
          >
            {data.map((item) => <Cell key={item.name} fill={riskColors[item.name]} />)}
            <CenterLabel total={total} label={label} />
          </Pie>
          <Tooltip content={<ChartTooltip />} />
          <Legend verticalAlign="bottom" iconType="circle" iconSize={9} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}

const successful = new Set(['completed', 'validated', 'stored', 'active', 'resolved', 'connected', 'available', 'local_demo'])
const active = new Set(['queued', 'running', 'validating', 'uploaded', 'pending', 'processing', 'unread', 'open'])
const failed = new Set(['failed', 'validation_failed', 'unavailable', 'cancelled', 'mismatch', 'rejected'])

function classifyStatuses(group = {}) {
  return Object.entries(group).reduce((result, [status, count]) => {
    const normalized = String(status).toLowerCase()
    const numeric = Number(count || 0)
    if (successful.has(normalized)) result.completed += numeric
    else if (active.has(normalized)) result.active += numeric
    else if (failed.has(normalized)) result.failed += numeric
    else result.other += numeric
    return result
  }, { completed: 0, active: 0, failed: 0, other: 0 })
}

export function PipelineStatusChart({ groups = {} }) {
  const data = Object.entries(groups).map(([name, statuses]) => ({ name, ...classifyStatuses(statuses) }))
  const total = data.reduce((sum, row) => sum + row.completed + row.active + row.failed + row.other, 0)
  if (!total) return <EmptyChart>No pipeline job states are recorded.</EmptyChart>

  return (
    <div className="role-dashboard__chart" role="img" aria-label="Recorded pipeline status counts">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--border-color)" />
          <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
          <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
          <Tooltip content={<ChartTooltip />} />
          <Legend iconType="circle" iconSize={8} />
          <Bar dataKey="completed" name="Completed" stackId="status" fill={palette.primary} radius={[0, 0, 4, 4]} />
          <Bar dataKey="active" name="In progress" stackId="status" fill={palette.blue} />
          <Bar dataKey="failed" name="Failed" stackId="status" fill={palette.red} />
          <Bar dataKey="other" name="Other" stackId="status" fill="var(--border-color)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function UsersByRoleChart({ values = {} }) {
  const data = Object.entries(values).map(([name, value]) => ({
    name: String(name).replaceAll('_', ' '),
    value: Number(value || 0)
  })).filter(item => item.value > 0)
  if (!data.length) return <EmptyChart>No active user-role counts are recorded.</EmptyChart>

  return (
    <div className="role-dashboard__chart" role="img" aria-label="Active users grouped by database role">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 18, left: 12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="4 4" horizontal={false} stroke="var(--border-color)" />
          <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
          <YAxis type="category" dataKey="name" width={82} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
          <Tooltip content={<ChartTooltip />} />
          <Bar dataKey="value" name="Users" fill={palette.purple} radius={[0, 7, 7, 0]} barSize={20} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function shortName(value, maximum = 18) {
  const text = String(value || 'Untitled')
  return text.length > maximum ? `${text.slice(0, maximum - 1)}…` : text
}

export function DatasetQualityChart({ datasets = [] }) {
  const data = datasets.slice(0, 7).reverse().map((dataset) => ({
    name: shortName(dataset.name || `Dataset ${dataset.id}`),
    valid: Number(dataset.valid_rows || 0),
    invalid: Number(dataset.invalid_rows || 0),
    duplicates: Number(dataset.duplicate_rows || 0)
  }))
  const total = data.reduce((sum, row) => sum + row.valid + row.invalid + row.duplicates, 0)
  if (!data.length || !total) return <EmptyChart>No parsed dataset row counts are recorded.</EmptyChart>

  return (
    <div className="role-dashboard__chart role-dashboard__chart--tall" role="img" aria-label="Valid, invalid and duplicate rows by recent dataset">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, left: 12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="4 4" horizontal={false} stroke="var(--border-color)" />
          <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 12 }} />
          <YAxis type="category" dataKey="name" width={108} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
          <Tooltip content={<ChartTooltip />} />
          <Legend iconType="circle" iconSize={8} />
          <Bar dataKey="valid" name="Valid" stackId="rows" fill={palette.primary} radius={[0, 0, 0, 0]} />
          <Bar dataKey="invalid" name="Invalid" stackId="rows" fill={palette.red} />
          <Bar dataKey="duplicates" name="Duplicate" stackId="rows" fill={palette.amber} radius={[0, 7, 7, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function metricPercent(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return null
  return number <= 1 ? number * 100 : number
}

export function ModelMetricsChart({ model }) {
  const metrics = model?.metrics || {}
  const data = [
    ['Accuracy', metrics.accuracy],
    ['Precision', metrics.precision],
    ['Recall', metrics.recall],
    ['F1 score', metrics.f1_score]
  ].map(([name, value]) => ({ name, value: metricPercent(value) })).filter(item => item.value !== null)
  if (!data.length) return <EmptyChart>No held-out model metrics are recorded.</EmptyChart>

  return (
    <div className="role-dashboard__chart" role="img" aria-label="Held-out active-model metrics">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--border-color)" />
          <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
          <YAxis domain={[0, 100]} tickFormatter={value => `${value}%`} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
          <Tooltip content={<ChartTooltip suffix="%" />} />
          <Bar dataKey="value" name="Score" fill={palette.blue} radius={[7, 7, 0, 0]} barSize={34} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function FeatureImportanceChart({ values = [] }) {
  const data = values.slice(0, 8).reverse().map(item => ({
    name: shortName(String(item.feature || '').replaceAll('_', ' '), 22),
    importance: Number(item.importance || 0)
  }))
  if (!data.length) return <EmptyChart>No verified feature importance is available.</EmptyChart>

  return (
    <div className="role-dashboard__chart role-dashboard__chart--tall" role="img" aria-label="Feature importance from the active saved model">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 18, left: 30, bottom: 0 }}>
          <CartesianGrid strokeDasharray="4 4" horizontal={false} stroke="var(--border-color)" />
          <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
          <YAxis type="category" dataKey="name" width={118} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
          <Tooltip content={<ChartTooltip />} />
          <Bar dataKey="importance" name="Importance" fill={palette.purple} radius={[0, 7, 7, 0]} barSize={17} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function AttendanceChart({ attendance = {} }) {
  const rawSource = attendance.by_status || attendance
  // Normalize keys to lowercase: the student branch returns capitalized status
  // counts ({ Present, Absent, Late }) while the teacher branch returns lowercase.
  const source = Object.fromEntries(
    Object.entries(rawSource || {}).map(([key, value]) => [String(key).toLowerCase(), value])
  )
  const colors = { present: palette.primary, absent: palette.red, late: palette.amber, leave: palette.blue }
  const data = ['present', 'absent', 'late', 'leave'].map((name) => ({
    name: name[0].toUpperCase() + name.slice(1),
    key: name,
    value: Number(source[name] || 0)
  })).filter(item => item.value > 0)
  const total = data.reduce((sum, item) => sum + item.value, 0)
  if (!total) return <EmptyChart>No attendance-session outcomes are recorded.</EmptyChart>

  return (
    <div className="role-dashboard__chart role-dashboard__chart--donut" role="img" aria-label={`Attendance outcomes from ${total} recorded sessions`}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius={62} outerRadius={88} paddingAngle={3} stroke="none" cx="50%" cy="45%">
            {data.map(item => <Cell key={item.key} fill={colors[item.key]} />)}
            <CenterLabel total={total} label="Sessions" />
          </Pie>
          <Tooltip content={<ChartTooltip />} />
          <Legend verticalAlign="bottom" iconType="circle" iconSize={9} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}

export function StudentPerformanceChart({ enrollments = [], academicRecords = [] }) {
  const records = enrollments.length ? enrollments.map(item => ({
    label: item.course_code,
    value: item.marks_obtained
  })) : academicRecords.map(item => ({ label: item.course_code, value: item.marks }))
  const data = records.filter(item => item.value !== null && item.value !== undefined && Number.isFinite(Number(item.value)))
    .slice(0, 8).reverse().map(item => ({ course: shortName(item.label, 12), marks: Number(item.value) }))
  if (!data.length) return <EmptyChart>No numeric course marks are recorded.</EmptyChart>

  return (
    <div className="role-dashboard__chart" role="img" aria-label="Recorded marks by course">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--border-color)" />
          <XAxis dataKey="course" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
          <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
          <Tooltip content={<ChartTooltip suffix="%" />} />
          <Bar dataKey="marks" name="Marks" fill={palette.purple} radius={[7, 7, 0, 0]} barSize={32} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function CohortAttendanceChart({ students = [] }) {
  const data = students.filter(item => item.attendance !== null && item.attendance !== undefined)
    .slice(0, 10).map(item => ({
      student: shortName(item.name || item.student_id, 14),
      attendance: Number(item.attendance)
    }))
  if (!data.length) return <EmptyChart>No student attendance percentages are recorded.</EmptyChart>

  return (
    <div className="role-dashboard__chart role-dashboard__chart--tall" role="img" aria-label="Attendance percentage for authorized students">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 10, left: -12, bottom: 10 }}>
          <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--border-color)" />
          <XAxis dataKey="student" axisLine={false} tickLine={false} angle={-28} textAnchor="end" height={62} tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
          <YAxis domain={[0, 100]} tickFormatter={value => `${value}%`} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
          <Tooltip content={<ChartTooltip suffix="%" />} />
          <Bar dataKey="attendance" name="Attendance" fill={palette.blue} radius={[7, 7, 0, 0]} barSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function PredictionTrendChart({ predictions = [] }) {
  const data = predictions.slice().reverse().map((item) => ({
    date: item.created_at ? new Date(item.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Recorded',
    risk: metricPercent(item.risk_score)
  })).filter(item => item.risk !== null)
  if (!data.length) return <EmptyChart>No prediction history is recorded.</EmptyChart>

  return (
    <div className="role-dashboard__chart" role="img" aria-label="Recorded prediction-risk history">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="riskArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={palette.amber} stopOpacity={0.35} />
              <stop offset="95%" stopColor={palette.amber} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--border-color)" />
          <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
          <YAxis domain={[0, 100]} tickFormatter={value => `${value}%`} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
          <Tooltip content={<ChartTooltip suffix="%" />} />
          <Area type="monotone" dataKey="risk" name="Risk score" stroke={palette.amber} strokeWidth={3} fill="url(#riskArea)" activeDot={{ r: 5 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function EngagementChart({ engagement = {} }) {
  const data = [
    ['LMS logins', engagement.activity_logins ?? engagement.profile_lms_logins],
    ['Clicks', engagement.clicks],
    ['Assignments', engagement.assignments_submitted],
    ['Minutes', engagement.minutes_active]
  ].filter(([, value]) => value !== null && value !== undefined).map(([name, value]) => ({ name, value: Number(value || 0) }))
  if (!data.length || !data.some(item => item.value > 0)) return <EmptyChart>No LMS activity totals are recorded.</EmptyChart>

  return (
    <div className="role-dashboard__chart" role="img" aria-label="Recorded LMS engagement totals">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 18, left: 8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="4 4" horizontal={false} stroke="var(--border-color)" />
          <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
          <YAxis type="category" dataKey="name" width={82} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
          <Tooltip content={<ChartTooltip />} />
          <Bar dataKey="value" name="Recorded" fill={palette.blue} radius={[0, 7, 7, 0]} barSize={19} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
