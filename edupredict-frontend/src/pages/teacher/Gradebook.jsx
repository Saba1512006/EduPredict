import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import Button from '../../components/ui/Button'
import useTeacherDashboard from '../../hooks/useTeacherDashboard'

const metric = (value, suffix = '') => value === null || value === undefined ? 'Not recorded' : `${value}${suffix}`

export function Gradebook() {
  const { data, loading, error, retry } = useTeacherDashboard()
  const students = data?.students || []
  return (
    <PageLayout role="teacher">
      <PageHeader title="Student Performance" description="Recorded GPA, attendance, and engagement indicators for students assigned to your classes." />
      {loading ? <div className="student-record-state" role="status">Loading authorized student performance...</div> : error ? (
        <div className="student-record-state is-error" role="alert"><span>{error}</span><Button size="sm" onClick={retry}>Retry</Button></div>
      ) : (
        <SectionCard title={`Authorized students (${students.length})`}>
          {!students.length ? <div className="student-record-empty">No student performance records are available for your current assignments.</div> : (
            <div className="directory-table-scroll"><table className="directory-table"><thead><tr><th>Student</th><th>Department</th><th>GPA</th><th>Attendance</th><th>LMS logins</th><th>Study hours</th></tr></thead><tbody>
              {students.map((student) => <tr key={student.student_id}><td><strong>{student.name}</strong><br /><small>{student.student_id}</small></td><td>{student.department || 'Not recorded'}</td><td>{metric(student.gpa)}</td><td>{metric(student.attendance, '%')}</td><td>{metric(student.lms_logins)}</td><td>{metric(student.study_hours)}</td></tr>)}
            </tbody></table></div>
          )}
        </SectionCard>
      )}
    </PageLayout>
  )
}

export default Gradebook
