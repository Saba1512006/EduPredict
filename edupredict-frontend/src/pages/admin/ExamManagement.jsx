import React from 'react'
import PageLayout from '../../components/layout/PageLayout'
import PageHeader from '../../components/layout/PageHeader'
import ExamsTab from './UserManagement/ExamsTab'

export function ExamManagement() {
  return (
    <PageLayout role="admin">
      <PageHeader 
        title="Assessment Schedule & Seating plans" 
        description="Verify room constraints, randomize seating allocation arrays, and assign invigilators."
      />
      <ExamsTab />
    </PageLayout>
  )
}

export default ExamManagement
