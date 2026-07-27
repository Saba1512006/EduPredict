import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import Button from '../../components/ui/Button'
import useStudentDashboard from '../../hooks/useStudentDashboard'

function display(value, suffix = '') {
  return value === null || value === undefined || value === '' ? 'Not recorded' : `${value}${suffix}`
}

export function AcademicProfile() {
  const { data, loading, error, retry } = useStudentDashboard()
  const profile = data?.profile

  return (
    <PageLayout role="student">
      <PageHeader title="My Academic Record" description="Personal registration and academic facts from your backend-linked student record." />
      {loading ? <div className="student-record-state" role="status">Loading your verified academic record...</div> : error ? (
        <div className="student-record-state is-error" role="alert"><span>{error}</span><Button size="sm" onClick={retry}>Retry</Button></div>
      ) : (
        <div className="student-record-grid">
          <SectionCard title="Registration">
            <dl className="student-record-list">
              <div><dt>Student name</dt><dd>{display(profile?.name)}</dd></div>
              <div><dt>Student ID</dt><dd>{display(profile?.student_id)}</dd></div>
              <div><dt>Department</dt><dd>{display(profile?.department)}</dd></div>
              <div><dt>Semester</dt><dd>{display(profile?.semester)}</dd></div>
              <div><dt>Status</dt><dd>{display(profile?.status)}</dd></div>
            </dl>
          </SectionCard>
          <SectionCard title="Academic summary">
            <dl className="student-record-list">
              <div><dt>GPA</dt><dd>{display(data?.academic_summary?.gpa)}</dd></div>
              <div><dt>Recorded courses</dt><dd>{display(data?.academic_summary?.recorded_courses)}</dd></div>
              <div><dt>Enrollments</dt><dd>{display(data?.academic_summary?.enrollments)}</dd></div>
              <div><dt>Attendance</dt><dd>{display(profile?.attendance, '%')}</dd></div>
              <div><dt>LMS logins</dt><dd>{display(profile?.lms_logins)}</dd></div>
            </dl>
          </SectionCard>
        </div>
      )}
    </PageLayout>
  )
}

export default AcademicProfile
