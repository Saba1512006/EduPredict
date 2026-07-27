import React, { useState } from 'react'
import SectionCard from '../../../components/layout/SectionCard'
import Button from '../../../components/ui/Button'
import Modal from '../../../components/ui/Modal'
import Input from '../../../components/ui/Input'
import FormGroup from '../../../components/forms/FormGroup'
import FormLabel from '../../../components/forms/FormLabel'
import StatusBadge from '../../../components/data/StatusBadge'
import showToast from '../../../components/ui/Toast'

export function ExamsTab() {
  const [exams, setExams] = useState([
    { id: 1, course_code: 'CS-402', course_name: 'Machine Learning Midterm', date: '2026-07-15', room: 'Exam Hall A', invigilator: 'Dr. Sarah Jenkins', status: 'Scheduled' },
    { id: 2, course_code: 'SE-304', course_name: 'Software Testing Quiz 2', date: '2026-07-18', room: 'Lab B', invigilator: 'Prof. Albert Pierce', status: 'Scheduled' }
  ])

  const [seatingPlan, setSeatingPlan] = useState(null)
  const [selectedExam, setSelectedExam] = useState(null)
  const [isScheduleOpen, setIsScheduleOpen] = useState(false)

  // Form states
  const [course, setCourse] = useState('')
  const [examName, setExamName] = useState('')
  const [date, setDate] = useState('')
  const [room, setRoom] = useState('')
  const [invigilator, setInvigilator] = useState('')

  const handleOpenSeatingPlan = (exam) => {
    setSelectedExam(exam)
    // Generate mock seating layout grid (e.g. 15 seats)
    const seats = Array.from({ length: 15 }, (_, i) => ({
      seatNo: `Row ${Math.floor(i / 5) + 1} - Seat ${(i % 5) + 1}`,
      studentId: `ST10${10 + i}`,
      studentName: ['Alex Rivera', 'Zainab Ahmed', 'Bilal Hassan', 'Sara Ali', 'Hamza Khan', 'Ayesha Malik', 'Mustafa Ali', 'Fatima Sana', 'Usman Tariq', 'Zoya Shah', 'Yahya Khan', 'Hina Riaz', 'Daniyal Asif', 'Rida Fatima', 'Saad Farooq'][i]
    }))
    setSeatingPlan(seats)
  }

  const handleScheduleExam = (e) => {
    e.preventDefault()
    if (!course || !date || !room || !invigilator) {
      showToast.error('Please complete all scheduling fields.')
      return
    }

    const newExam = {
      id: Date.now(),
      course_code: course,
      course_name: examName || `${course} Assessment`,
      date,
      room,
      invigilator,
      status: 'Scheduled'
    }

    setExams(prev => [...prev, newExam])
    setIsScheduleOpen(false)
    showToast.success(`Exam scheduled for ${course} in ${room}.`)
    // Clear forms
    setCourse('')
    setExamName('')
    setDate('')
    setRoom('')
    setInvigilator('')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <SectionCard 
        title="Active Exam Schedules"
        actions={
          <Button onClick={() => setIsScheduleOpen(true)} size="sm">
            Schedule Exam Assessment
          </Button>
        }
      >
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-base)' }}>
            <thead>
              <tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', backgroundColor: 'var(--bg-hover)' }}>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Course Code</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Assessment Name</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Date</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Exam Room</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Invigilator</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Status</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {exams.map((ex) => (
                <tr key={ex.id} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                  <td style={{ padding: '12px 16px', fontWeight: '600' }}>{ex.course_code}</td>
                  <td style={{ padding: '12px 16px' }}>{ex.course_name}</td>
                  <td style={{ padding: '12px 16px' }}>{ex.date}</td>
                  <td style={{ padding: '12px 16px' }}>{ex.room}</td>
                  <td style={{ padding: '12px 16px' }}>{ex.invigilator}</td>
                  <td style={{ padding: '12px 16px' }}><StatusBadge status={ex.status} /></td>
                  <td style={{ padding: '12px 16px' }}>
                    <Button variant="secondary" size="sm" onClick={() => handleOpenSeatingPlan(ex)}>
                      View Seating Plan
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Visual Seating Plan Overlay */}
      {seatingPlan && selectedExam && (
        <SectionCard title={`Seating Plan: ${selectedExam.course_name} (${selectedExam.room})`}>
          <p style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)', marginTop: '-8px', marginBottom: '16px' }}>
            Interactive sharded seating allocation matrix. 
            Re-invigilated by {selectedExam.invigilator}.
          </p>
          <div 
            style={{ 
              display: 'grid', 
              gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', 
              gap: '12px' 
            }}
          >
            {seatingPlan.map((s, idx) => (
              <div 
                key={idx}
                style={{
                  padding: '12px',
                  backgroundColor: 'var(--bg-hover)',
                  border: 'var(--border-width) solid var(--border-color)',
                  borderRadius: 'var(--ctrl-radius)',
                  textAlign: 'center',
                  transition: 'var(--transition-smooth)'
                }}
                onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--primary)'}
                onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border-color)'}
              >
                <div style={{ fontSize: '10px', fontWeight: '800', color: 'var(--primary)', textTransform: 'uppercase', marginBottom: '4px' }}>
                  {s.seatNo}
                </div>
                <div style={{ fontSize: 'var(--fs-base)', fontWeight: '700', color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                  {s.studentName}
                </div>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                  {s.studentId}
                </div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
            <Button variant="secondary" size="sm" onClick={() => setSeatingPlan(null)}>
              Close Seating Layout
            </Button>
          </div>
        </SectionCard>
      )}

      {/* Schedule Exam Modal */}
      <Modal isOpen={isScheduleOpen} onClose={() => setIsScheduleOpen(false)} title="Schedule Exam Assessment">
        <form onSubmit={handleScheduleExam} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <FormGroup>
            <FormLabel required>Course Code</FormLabel>
            <Input placeholder="e.g. CS-402" value={course} onChange={e => setCourse(e.target.value)} required />
          </FormGroup>
          <FormGroup>
            <FormLabel>Assessment Name</FormLabel>
            <Input placeholder="e.g. Machine Learning Final Exam" value={examName} onChange={e => setExamName(e.target.value)} />
          </FormGroup>
          <FormGroup>
            <FormLabel required>Exam Date</FormLabel>
            <Input type="date" value={date} onChange={e => setDate(e.target.value)} required />
          </FormGroup>
          <FormGroup>
            <FormLabel required>Exam Room / Location</FormLabel>
            <Input placeholder="e.g. Exam Hall A" value={room} onChange={e => setRoom(e.target.value)} required />
          </FormGroup>
          <FormGroup>
            <FormLabel required>Invigilator Instructor</FormLabel>
            <Input placeholder="e.g. Dr. Sarah Jenkins" value={invigilator} onChange={e => setInvigilator(e.target.value)} required />
          </FormGroup>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
            <Button variant="secondary" size="sm" onClick={() => setIsScheduleOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm">
              Schedule Exam
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

export default ExamsTab
