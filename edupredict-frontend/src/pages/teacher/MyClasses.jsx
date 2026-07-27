import React from 'react'
import { useNavigate } from 'react-router-dom'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import Button from '../../components/ui/Button'
import useTeacherDashboard from '../../hooks/useTeacherDashboard'

const shown = (value) => value === null || value === undefined || value === '' ? 'Not recorded' : value

export function MyClasses() {
  const navigate = useNavigate()
  const { data, loading, error, retry } = useTeacherDashboard()
  const classes = data?.classes || []
  return (
    <PageLayout role="teacher">
      <PageHeader title="My Students" description="Course assignments and enrollment counts returned for your authenticated teacher account." />
      {loading ? <div className="student-record-state" role="status">Loading assigned classes...</div> : error ? (
        <div className="student-record-state is-error" role="alert"><span>{error}</span><Button size="sm" onClick={retry}>Retry</Button></div>
      ) : !classes.length ? <div className="student-record-state">No classes are assigned to this teacher account.</div> : (
        <div className="teacher-class-grid">
          {classes.map((course) => (
            <SectionCard key={`${course.course_code}-${course.semester_id}-${course.section}`} title={`${shown(course.course_name)} (${shown(course.course_code)})`} actions={
              <Button size="sm" onClick={() => navigate(`/teacher/classes/${encodeURIComponent(course.course_code)}/roster`)}>View Student Roster</Button>
            }>
              <dl className="student-record-list">
                <div><dt>Semester</dt><dd>{shown(course.semester_id)}</dd></div>
                <div><dt>Section</dt><dd>{shown(course.section)}</dd></div>
                <div><dt>Room</dt><dd>{shown(course.room)}</dd></div>
                <div><dt>Enrolled students</dt><dd>{shown(course.enrolled_count)}</dd></div>
              </dl>
            </SectionCard>
          ))}
        </div>
      )}
    </PageLayout>
  )
}

export default MyClasses
