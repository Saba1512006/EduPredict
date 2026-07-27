import React, { useState } from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import FileUpload from '../../components/forms/FileUpload'
import StatusBadge from '../../components/data/StatusBadge'
import Button from '../../components/ui/Button'
import showToast from '../../components/ui/Toast'

export function Assignments() {
  const [tasks, setTasks] = useState([
    { id: 1, title: 'MapReduce Matrix Multiplication', course: 'CS-402', due: '2026-07-20', status: 'Pending', submission: null },
    { id: 2, title: 'Decision Trees Fitting Lab', course: 'CS-402', due: '2026-07-10', status: 'Submitted', submission: 'fitting_lab.py' }
  ])

  const [activeTask, setActiveTask] = useState(null)

  const handleSubmitFile = (file) => {
    if (file && activeTask) {
      setTasks(prev => prev.map(t => 
        t.id === activeTask.id ? { ...t, status: 'Submitted', submission: file.name } : t
      ))
      showToast.success(`Successfully uploaded ${file.name} for task: ${activeTask.title}`)
      setActiveTask(null)
    }
  }

  return (
    <PageLayout role="student">
      <PageHeader 
        title="My Tasks & Assignments" 
        description="Verify assessment deadlines, view completed submissions, and upload source files."
      />

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '24px', alignItems: 'flex-start' }}>
        {/* Tasks list */}
        <SectionCard title="Weekly Course Assignments">
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-base)' }}>
              <thead>
                <tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', backgroundColor: 'var(--bg-hover)' }}>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Task Assignment</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Class</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Deadline</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Status</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((task) => (
                  <tr key={task.id} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{ fontWeight: '750', color: 'var(--text-primary)' }}>{task.title}</span>
                        {task.submission && (
                          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--primary)' }}>
                            Attached: {task.submission}
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '12px 16px', fontWeight: '600' }}>{task.course}</td>
                    <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{task.due}</td>
                    <td style={{ padding: '12px 16px' }}><StatusBadge status={task.status} /></td>
                    <td style={{ padding: '12px 16px' }}>
                      {task.status !== 'Submitted' ? (
                        <Button variant="primary" size="sm" onClick={() => setActiveTask(task)}>
                          Upload Submission
                        </Button>
                      ) : (
                        <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>Completed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        {/* Upload Drawer side element */}
        <SectionCard title="Submit Assessment Form">
          {activeTask ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ fontSize: 'var(--fs-sm)' }}>
                Submitting for: <strong style={{ color: 'var(--text-primary)' }}>{activeTask.title}</strong>
              </div>
              <FileUpload onFileSelect={handleSubmitFile} accept=".py, .ipynb, .pdf, .zip" label="Click or drop homework here" />
              <Button variant="secondary" size="sm" onClick={() => setActiveTask(null)}>
                Cancel upload
              </Button>
            </div>
          ) : (
            <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--fs-sm)' }}>
              Select a pending assignment from the list to enable submission upload controls.
            </div>
          )}
        </SectionCard>
      </div>
    </PageLayout>
  )
}

export default Assignments
