import React, { useState } from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import SectionCard from '../../components/layout/SectionCard'
import FileUpload from '../../components/forms/FileUpload'
import showToast from '../../components/ui/Toast'

export function CourseMaterials() {
  const [materials, setMaterials] = useState([
    { name: 'Syllabus_ML_2026.pdf', size: '1.2 MB', course: 'CS-402', date: '2026-07-01' },
    { name: 'Lecture1_MapReduce_Aggregations.pdf', size: '3.4 MB', course: 'CS-402', date: '2026-07-05' }
  ])

  const handleUpload = (file) => {
    if (file) {
      const newMat = {
        name: file.name,
        size: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
        course: 'CS-402',
        date: new Date().toISOString().split('T')[0]
      }
      setMaterials(prev => [...prev, newMat])
      showToast.success(`Uploaded ${file.name} successfully.`)
    }
  }

  return (
    <PageLayout role="teacher">
      <PageHeader 
        title="Course Materials & Handouts" 
        description="Share course syllabus, lecture PDF slides, and assignments files with registered students."
      />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '24px' }}>
        <SectionCard title="Upload Course Materials">
          <FileUpload onFileSelect={handleUpload} accept=".pdf, .ppt, .zip" label="Drag & drop pdf slides here, or click to upload" />
        </SectionCard>

        <SectionCard title="Active Handouts List">
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-base)' }}>
              <thead>
                <tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', backgroundColor: 'var(--bg-hover)' }}>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Material File</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Course ID</th>
                  <th style={{ padding: '12px 16px', fontWeight: '700' }}>Upload Date</th>
                </tr>
              </thead>
              <tbody>
                {materials.map((m, idx) => (
                  <tr key={idx} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{ fontWeight: '750', color: 'var(--text-primary)' }}>{m.name}</span>
                        <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>File size: {m.size}</span>
                      </div>
                    </td>
                    <td style={{ padding: '12px 16px', fontWeight: '600' }}>{m.course}</td>
                    <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{m.date}</td>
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

export default CourseMaterials
