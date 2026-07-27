import React from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import DataTable from '../../components/data/DataTable'
import DataExportButton from '../../components/data/DataExportButton'
import Button from '../../components/ui/Button'
import { teacherService } from '../../services/teacherService'

const recorded = (value, suffix = '') => value === null || value === undefined ? 'Not recorded' : `${value}${suffix}`

export function ClassRoster() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [state, setState] = React.useState({ rows: [], loading: true, error: '' })

  const load = React.useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const response = await teacherService.getClassRoster(id)
      if (!response?.success || !Array.isArray(response?.data)) throw new Error(response?.message || 'The roster is unavailable.')
      setState({ rows: response.data, loading: false, error: '' })
    } catch (error) {
      setState({ rows: [], loading: false, error: error.response?.data?.message || error.message || 'The roster API is unavailable.' })
    }
  }, [id])

  React.useEffect(() => { load() }, [load])

  const columns = [
    { accessorKey: 'student_id', header: 'Student ID' },
    { accessorKey: 'name', header: 'Name', cell: (info) => <strong>{recorded(info.getValue())}</strong> },
    { accessorKey: 'email', header: 'Email' },
    { accessorKey: 'gpa', header: 'GPA', cell: (info) => recorded(info.getValue()) },
    { accessorKey: 'attendance', header: 'Attendance', cell: (info) => recorded(info.getValue(), '%') },
    { accessorKey: 'status', header: 'Enrollment status', cell: (info) => recorded(info.getValue()) }
  ]

  const exportHeaders = { student_id: 'Student ID', name: 'Name', email: 'Email', gpa: 'GPA', attendance: 'Attendance', status: 'Status' }

  return (
    <PageLayout role="teacher">
      <div id="roster-view">
        <PageHeader title={`Student Roster: ${id}`} description="Students returned by the backend for this assigned course." actions={
          <div className="route-state-actions" style={{ marginTop: 0 }}>
            <Button variant="secondary" size="sm" onClick={() => navigate('/teacher/classes')}>Back to My Students</Button>
            {state.rows.length > 0 && <DataExportButton data={state.rows} headers={exportHeaders} elementId="roster-view" filename={`${id}_roster`} />}
          </div>
        } />
        {state.loading ? <div className="student-record-state" role="status">Loading authorized roster...</div> : state.error ? (
          <div className="student-record-state is-error" role="alert"><span>{state.error}</span><Button size="sm" onClick={load}>Retry</Button></div>
        ) : (
          <SectionCard title={`Enrolled students (${state.rows.length})`}>
            {state.rows.length ? <DataTable columns={columns} data={state.rows} /> : <div className="student-record-empty">No students are enrolled in this assigned course.</div>}
          </SectionCard>
        )}
      </div>
    </PageLayout>
  )
}

export default ClassRoster
