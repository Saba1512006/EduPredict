import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import StatusBadge from '../../components/data/StatusBadge'

export function CoursesEnrollment() {
  const currentCourses = [
    { code: 'CS-402', name: 'Machine Learning', credits: 4, instructor: 'Dr. Sarah Jenkins', status: 'In Progress' },
    { code: 'SE-304', name: 'Software Testing', credits: 3, instructor: 'Prof. Albert Pierce', status: 'Completed' }
  ]

  return (
    <PageLayout role="student">
      <PageHeader 
        title="My Enrolled Courses" 
        description="Verify active course registrations, credit counts, and instructors."
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '24px' }}>
        {currentCourses.map((c) => (
          <SectionCard key={c.code} title={`${c.name} (${c.code})`}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: 'var(--fs-base)' }}>
              <div><strong>Credits:</strong> {c.credits} Cr.</div>
              <div><strong>Instructor:</strong> {c.instructor}</div>
              <div><strong>Status:</strong> <StatusBadge status={c.status} /></div>
            </div>
          </SectionCard>
        ))}
      </div>
    </PageLayout>
  )
}

export default CoursesEnrollment
