import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'

export function ScheduleCalendar() {
  const sessions = [
    { day: 'Mon / Wed', time: '10:00 - 11:30', course: 'CS-402 Machine Learning', room: 'Classroom 3' },
    { day: 'Tue / Thu', time: '12:00 - 13:30', course: 'SE-304 Software Testing', room: 'Classroom 5' }
  ]

  return (
    <PageLayout role="student">
      <PageHeader 
        title="Timetable Calendar" 
        description="Verify weekly lecture schedules, seminar hours, and final exam time constraints."
      />

      <SectionCard title="My Class Timetable">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {sessions.map((slot, idx) => (
            <div 
              key={idx}
              style={{
                padding: '16px',
                backgroundColor: 'var(--bg-surface)',
                border: 'var(--border-width) solid var(--border-color)',
                borderRadius: 'var(--card-radius)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                transition: 'var(--transition-smooth)'
              }}
              onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--bg-hover)'}
              onMouseLeave={e => e.currentTarget.style.backgroundColor = 'var(--bg-surface)'}
            >
              <div>
                <span style={{ fontSize: 'var(--fs-xs)', fontWeight: '800', color: 'var(--primary)', textTransform: 'uppercase' }}>
                  {slot.day}
                </span>
                <h4 style={{ margin: '4px 0 0 0', fontSize: 'var(--fs-base)', color: 'var(--text-primary)' }}>
                  {slot.course}
                </h4>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 'var(--fs-sm)', fontWeight: '750', color: 'var(--text-primary)' }}>{slot.time}</div>
                <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{slot.room}</span>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </PageLayout>
  )
}

export default ScheduleCalendar
