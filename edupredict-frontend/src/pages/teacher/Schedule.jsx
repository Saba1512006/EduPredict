import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'

export function Schedule() {
  const scheduleSlots = [
    { day: 'Monday', time: '10:00 - 11:30', course: 'CS-402 Machine Learning', room: 'Classroom 3' },
    { day: 'Tuesday', time: '12:00 - 13:30', course: 'CS-408 Natural Language Processing', room: 'Classroom 5' },
    { day: 'Wednesday', time: '10:00 - 11:30', course: 'CS-402 Machine Learning', room: 'Classroom 3' },
    { day: 'Thursday', time: '12:00 - 13:30', course: 'CS-408 Natural Language Processing', room: 'Classroom 5' },
    { day: 'Friday', time: '09:00 - 12:00', course: 'CS-201 Object Oriented Programming', room: 'Lab B' }
  ]

  return (
    <PageLayout role="teacher">
      <PageHeader 
        title="Lecture Schedule Calendar" 
        description="Review assigned lecture schedule timeslots and exam locations."
      />

      <SectionCard title="Weekly Schedule Overview">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {scheduleSlots.map((slot, idx) => (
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
                gap: '16px',
                transition: 'var(--transition-smooth)'
              }}
              onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--bg-hover)'}
              onMouseLeave={e => e.currentTarget.style.backgroundColor = 'var(--bg-surface)'}
            >
              <div>
                <span style={{ fontSize: 'var(--fs-sm)', fontWeight: '800', color: 'var(--primary)', textTransform: 'uppercase' }}>
                  {slot.day}
                </span>
                <h4 style={{ margin: '4px 0 0 0', fontSize: 'var(--fs-base)', color: 'var(--text-primary)' }}>
                  {slot.course}
                </h4>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 'var(--fs-sm)', fontWeight: '700', color: 'var(--text-primary)' }}>{slot.time}</div>
                <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>Room: {slot.room}</span>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </PageLayout>
  )
}

export default Schedule
