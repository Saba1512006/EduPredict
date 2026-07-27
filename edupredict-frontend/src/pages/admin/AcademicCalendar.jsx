import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'

export function AcademicCalendar() {
  // Generate days for July 2026
  const calendarDays = Array.from({ length: 31 }, (_, i) => {
    const dayNo = i + 1
    let event = null
    if (dayNo === 10) event = 'Telemetries audit sync'
    if (dayNo === 15) event = 'CS-402 Midterm Exam'
    if (dayNo === 18) event = 'SE-304 Quiz 2'
    if (dayNo === 25) event = 'Curriculum Review meeting'
    return { dayNo, event }
  })

  const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

  return (
    <PageLayout role="admin">
      <PageHeader 
        title="Academic Scheduling Calendar" 
        description="Review semesters terms schedules, exam timelines, and department meetings."
      />

      <SectionCard title="July 2026 Grid Overview">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {/* Day labels header */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '8px', textAlign: 'center', fontWeight: '700', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
            {dayLabels.map(label => (
              <div key={label}>{label}</div>
            ))}
          </div>

          {/* Calendar grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '8px' }}>
            {/* Blank placeholders to shift calendar start to Wed (July 1, 2026 was Wednesday) */}
            <div />
            <div />
            {calendarDays.map(d => (
              <div
                key={d.dayNo}
                style={{
                  minHeight: '80px',
                  backgroundColor: d.event ? 'var(--primary-light)' : 'var(--bg-surface)',
                  border: d.event ? '1px solid var(--primary)' : 'var(--border-width) solid var(--border-color)',
                  borderRadius: 'var(--ctrl-radius)',
                  padding: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                  transition: 'var(--transition-smooth)'
                }}
                onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.03)'}
                onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
              >
                <span style={{ fontSize: 'var(--fs-base)', fontWeight: '700', color: d.event ? 'var(--primary)' : 'var(--text-primary)' }}>
                  {d.dayNo}
                </span>
                {d.event && (
                  <span style={{ fontSize: '10px', fontWeight: '750', color: 'var(--primary-dark)', lineHeight: '1.2' }}>
                    {d.event}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </SectionCard>
    </PageLayout>
  )
}

export default AcademicCalendar
