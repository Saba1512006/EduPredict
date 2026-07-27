import React, { useState } from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import FormGroup from '../../components/forms/FormGroup'
import FormLabel from '../../components/forms/FormLabel'
import StatusBadge from '../../components/data/StatusBadge'
import showToast from '../../components/ui/Toast'

export function AcademicStructure() {
  const [semesters, setSemesters] = useState([
    { id: '2026-FALL', name: 'Fall 2026 Semester', status: 'Active', coursesCount: 14 },
    { id: '2026-SPRING', name: 'Spring 2026 Semester', status: 'Completed', coursesCount: 12 }
  ])

  const [courses, setCourses] = useState([
    { code: 'CS-402', name: 'Machine Learning', dept: 'Computer Science', credits: 4, status: 'Active' },
    { code: 'SE-304', name: 'Software Testing', dept: 'Software Engineering', credits: 3, status: 'Active' },
    { code: 'IT-201', name: 'Web Applications Dev', dept: 'Information Technology', credits: 3, status: 'Active' }
  ])

  // Form inputs
  const [courseCode, setCourseCode] = useState('')
  const [courseName, setCourseName] = useState('')
  const [credits, setCredits] = useState(3)

  const handleAddCourse = (e) => {
    e.preventDefault()
    if (!courseCode || !courseName) {
      showToast.error('Please enter course code and name.')
      return
    }
    const newCourse = {
      code: courseCode,
      name: courseName,
      dept: 'Software Engineering',
      credits: Number(credits),
      status: 'Active'
    }
    setCourses(prev => [...prev, newCourse])
    setCourseCode('')
    setCourseName('')
    showToast.success(`Course ${courseCode} registered successfully.`)
  }

  return (
    <PageLayout role="admin">
      <PageHeader 
        title="Academic Curricula & Structure" 
        description="Configure active terms, register core course modules, and assign department boundaries."
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '24px' }}>
        {/* Course management list */}
        <SectionCard title="Active Courses Registry">
          <div style={{ overflowX: 'auto', marginBottom: '24px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-base)' }}>
              <thead>
                <tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', backgroundColor: 'var(--bg-hover)' }}>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Course Code</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Course Name</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Credits</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {courses.map((c) => (
                  <tr key={c.code} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                    <td style={{ padding: '12px 16px', fontWeight: '700' }}>{c.code}</td>
                    <td style={{ padding: '12px 16px' }}>{c.name}</td>
                    <td style={{ padding: '12px 16px', fontWeight: '600' }}>{c.credits} Cr.</td>
                    <td style={{ padding: '12px 16px' }}><StatusBadge status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Quick Add Course */}
          <form onSubmit={handleAddCourse} style={{ borderTop: 'var(--border-width) solid var(--border-color)', paddingTop: '16px' }}>
            <h4 style={{ margin: '0 0 12px 0', fontSize: 'var(--fs-md)' }}>Register New Course Module</h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              <FormGroup style={{ flex: 1, minWidth: '120px', marginBottom: 0 }}>
                <FormLabel required>Course Code</FormLabel>
                <Input placeholder="e.g. CS-408" value={courseCode} onChange={e => setCourseCode(e.target.value)} required />
              </FormGroup>
              <FormGroup style={{ flex: 2, minWidth: '180px', marginBottom: 0 }}>
                <FormLabel required>Course Title</FormLabel>
                <Input placeholder="e.g. Natural Language Processing" value={courseName} onChange={e => setCourseName(e.target.value)} required />
              </FormGroup>
              <FormGroup style={{ flex: 1, minWidth: '80px', marginBottom: 0 }}>
                <FormLabel>Credits</FormLabel>
                <Input type="number" min="1" max="4" value={credits} onChange={e => setCredits(Number(e.target.value))} />
              </FormGroup>
            </div>
            <Button type="submit" size="sm" style={{ marginTop: '12px', width: '100%' }}>
              Register Course
            </Button>
          </form>
        </SectionCard>

        {/* Semesters configuration */}
        <SectionCard title="Academic Semesters Registry">
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-base)' }}>
              <thead>
                <tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', backgroundColor: 'var(--bg-hover)' }}>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Semester ID</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Semester Name</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Registered Courses</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {semesters.map((s) => (
                  <tr key={s.id} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                    <td style={{ padding: '12px 16px', fontWeight: '700' }}>{s.id}</td>
                    <td style={{ padding: '12px 16px' }}>{s.name}</td>
                    <td style={{ padding: '12px 16px', fontWeight: '600' }}>{s.coursesCount} courses</td>
                    <td style={{ padding: '12px 16px' }}><StatusBadge status={s.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    </PageLayout>
  )
}

export default AcademicStructure
