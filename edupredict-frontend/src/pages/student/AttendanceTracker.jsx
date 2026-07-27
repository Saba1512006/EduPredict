import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import Button from '../../components/ui/Button'
import ProgressBar from '../../components/charts/ProgressBar'
import useStudentDashboard from '../../hooks/useStudentDashboard'

export function AttendanceTracker() {
  const { data, loading, error, retry } = useStudentDashboard()
  const attendance = data?.attendance
  const recorded = attendance?.recorded_percentage
  const history = attendance?.history || []

  return (
    <PageLayout role="student">
      <PageHeader title="My Attendance" description="Your recorded attendance summary and session history. Missing values remain explicitly unrecorded." />
      {loading ? <div className="student-record-state" role="status">Loading your attendance...</div> : error ? (
        <div className="student-record-state is-error" role="alert"><span>{error}</span><Button size="sm" onClick={retry}>Retry</Button></div>
      ) : (
        <>
          <SectionCard title="Recorded attendance">
            {recorded === null || recorded === undefined ? (
              <div className="student-record-empty">Attendance percentage has not been recorded for this student.</div>
            ) : (
              <ProgressBar label="Overall attendance" value={Number(recorded)} max={100} color={Number(recorded) < 75 ? 'var(--text-danger)' : 'var(--primary)'} />
            )}
            <p className="student-record-note">{attendance?.session_records || 0} individual session record(s) are available.</p>
          </SectionCard>
          <SectionCard title="Recent sessions">
            {!history.length ? <div className="student-record-empty">No individual attendance sessions are recorded.</div> : (
              <div className="directory-table-scroll"><table className="directory-table"><thead><tr><th>Date</th><th>Course</th><th>Session type</th><th>Status</th></tr></thead><tbody>
                {history.map((row, index) => <tr key={`${row.session_date}-${row.course_code}-${index}`}><td>{row.session_date || 'Not recorded'}</td><td>{row.course_code || 'Not recorded'}</td><td>{row.session_type || 'Not recorded'}</td><td>{row.status || 'Not recorded'}</td></tr>)}
              </tbody></table></div>
            )}
          </SectionCard>
        </>
      )}
    </PageLayout>
  )
}

export default AttendanceTracker
