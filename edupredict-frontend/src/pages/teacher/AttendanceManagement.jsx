import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import Button from '../../components/ui/Button'
import ProgressBar from '../../components/charts/ProgressBar'
import useTeacherDashboard from '../../hooks/useTeacherDashboard'

export function AttendanceManagement() {
  const { data, loading, error, retry } = useTeacherDashboard()
  const attendance = data?.attendance
  const students = data?.students || []
  return (
    <PageLayout role="teacher">
      <PageHeader title="Attendance" description="Read-only attendance evidence for students assigned to your current classes." />
      {loading ? <div className="student-record-state" role="status">Loading authorized attendance records...</div> : error ? (
        <div className="student-record-state is-error" role="alert"><span>{error}</span><Button size="sm" onClick={retry}>Retry</Button></div>
      ) : (
        <>
          <SectionCard title="Assigned-student attendance summary">
            {attendance?.average_percentage === null || attendance?.average_percentage === undefined
              ? <div className="student-record-empty">No aggregate attendance percentage is recorded.</div>
              : <ProgressBar label="Average recorded attendance" value={Number(attendance.average_percentage)} max={100} color={Number(attendance.average_percentage) < 75 ? 'var(--text-danger)' : 'var(--primary)'} />}
            <div className="teacher-attendance-counts">
              <span>Session records <strong>{attendance?.recorded_sessions || 0}</strong></span>
              <span>Present <strong>{attendance?.present || 0}</strong></span>
              <span>Absent <strong>{attendance?.absent || 0}</strong></span>
              <span>Late <strong>{attendance?.late || 0}</strong></span>
              <span>Leave <strong>{attendance?.leave || 0}</strong></span>
            </div>
          </SectionCard>
          <SectionCard title="Authorized students">
            {!students.length ? <div className="student-record-empty">No assigned student attendance is available.</div> : (
              <div className="directory-table-scroll"><table className="directory-table"><thead><tr><th>Student ID</th><th>Name</th><th>Department</th><th>Recorded attendance</th></tr></thead><tbody>
                {students.map((student) => <tr key={student.student_id}><td>{student.student_id}</td><td><strong>{student.name}</strong></td><td>{student.department || 'Not recorded'}</td><td>{student.attendance === null || student.attendance === undefined ? 'Not recorded' : `${student.attendance}%`}</td></tr>)}
              </tbody></table></div>
            )}
          </SectionCard>
        </>
      )}
    </PageLayout>
  )
}

export default AttendanceManagement
