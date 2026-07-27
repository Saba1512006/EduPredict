import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import StatusBadge from '../../components/data/StatusBadge'

export function GradesPerformance() {
  const gradesList = [
    { code: 'SE-304', course_name: 'Software Testing', semester: '2026-SPRING', marks: 88, grade: 'A', status: 'Completed' },
    { code: 'CS-402', course_name: 'Machine Learning', semester: '2026-SPRING', marks: 45, grade: 'F', status: 'Completed' }
  ]

  return (
    <PageLayout role="student">
      <PageHeader 
        title="Grades & Transcripts" 
        description="Verify your term GPAs, final grade cards, and cumulative academic credit indexes."
      />

      <SectionCard title="Academic Grades Ledger">
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-base)' }}>
            <thead>
              <tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', backgroundColor: 'var(--bg-hover)' }}>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Course</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Semester</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Marks</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Grade</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {gradesList.map((g, idx) => (
                <tr key={idx} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontWeight: '750', color: 'var(--text-primary)' }}>{g.course_name}</span>
                      <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{g.code}</span>
                    </div>
                  </td>
                  <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{g.semester}</td>
                  <td style={{ padding: '12px 16px', fontWeight: '600' }}>{g.marks || '-'}</td>
                  <td style={{ padding: '12px 16px', fontWeight: '800', color: g.grade === 'F' ? 'var(--text-danger)' : 'var(--primary)' }}>
                    {g.grade}
                  </td>
                  <td style={{ padding: '12px 16px' }}><StatusBadge status={g.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </PageLayout>
  )
}

export default GradesPerformance
