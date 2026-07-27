import React, { useState } from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import Button from '../../components/ui/Button'
import Modal from '../../components/ui/Modal'
import Input from '../../components/ui/Input'
import FormGroup from '../../components/forms/FormGroup'
import FormLabel from '../../components/forms/FormLabel'
import StatusBadge from '../../components/data/StatusBadge'
import showToast from '../../components/ui/Toast'

export function Assignments() {
  const [assignments, setAssignments] = useState([
    { id: 1, title: 'MapReduce Matrix Multiplication', course: 'CS-402', due: '2026-07-20', submissions: '38/42', status: 'Active' },
    { id: 2, title: 'Decision Trees Fitting Lab', course: 'CS-402', due: '2026-07-10', submissions: '42/42', status: 'Closed' }
  ])

  const [isOpen, setIsOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [course, setCourse] = useState('CS-402')
  const [due, setDue] = useState('')

  const handleCreate = (e) => {
    e.preventDefault()
    if (!title || !due) return

    const newAssignment = {
      id: Date.now(),
      title,
      course,
      due,
      submissions: `0/42`,
      status: 'Active'
    }
    setAssignments(prev => [...prev, newAssignment])
    setIsOpen(false)
    setTitle('')
    setDue('')
    showToast.success(`Assignment "${title}" posted successfully.`)
  }

  return (
    <PageLayout role="teacher">
      <PageHeader 
        title="Assignments Desk" 
        description="Configure class tasks, assign deadline thresholds, and review student response counts."
        actions={
          <Button onClick={() => setIsOpen(true)} size="sm">
            Create Assignment
          </Button>
        }
      />

      <SectionCard title="Task Assignments List">
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-base)' }}>
            <thead>
              <tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', backgroundColor: 'var(--bg-hover)' }}>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Task Assignment Title</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Class</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Due Date</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Submissions</th>
                <th style={{ padding: '12px 16px', fontWeight: '700' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {assignments.map((asg) => (
                <tr key={asg.id} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                  <td style={{ padding: '12px 16px', fontWeight: '750', color: 'var(--text-primary)' }}>{asg.title}</td>
                  <td style={{ padding: '12px 16px', fontWeight: '600' }}>{asg.course}</td>
                  <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{asg.due}</td>
                  <td style={{ padding: '12px 16px', fontWeight: '600' }}>{asg.submissions}</td>
                  <td style={{ padding: '12px 16px' }}><StatusBadge status={asg.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Create Class Assignment Task">
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <FormGroup>
            <FormLabel required>Assignment Title</FormLabel>
            <Input placeholder="e.g. Neural Networks Propagation Lab" value={title} onChange={e => setTitle(e.target.value)} required />
          </FormGroup>

          <FormGroup>
            <FormLabel required>Class Section</FormLabel>
            <Select value={course} onChange={e => setCourse(e.target.value)}>
              <option value="CS-402">CS-402 Machine Learning</option>
              <option value="CS-408">CS-408 Natural Language Processing</option>
            </Select>
          </FormGroup>

          <FormGroup>
            <FormLabel required>Due Date Threshold</FormLabel>
            <Input type="date" value={due} onChange={e => setDue(e.target.value)} required />
          </FormGroup>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
            <Button variant="secondary" size="sm" onClick={() => setIsOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm">
              Post Task
            </Button>
          </div>
        </form>
      </Modal>
    </PageLayout>
  )
}

export default Assignments
