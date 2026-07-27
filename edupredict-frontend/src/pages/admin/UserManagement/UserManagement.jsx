import React from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import PageLayout from '../../../components/layout/PageLayout'
import PageHeader from '../../../components/layout/PageHeader'
import SectionCard from '../../../components/layout/SectionCard'
import StudentsTab from './StudentsTab'
import TeachersTab from './TeachersTab'
import AnalystsTab from './AnalystsTab'
import PermissionsTab from './PermissionsTab'
import ExamsTab from './ExamsTab'

export function UserManagement() {
  const { tab = 'students' } = useParams()
  const navigate = useNavigate()

  const tabs = [
    { id: 'students', label: 'Students' },
    { id: 'teachers', label: 'Teachers' },
    { id: 'analysts', label: 'Data Analysts' },
    { id: 'permissions', label: 'Permissions Matrix' },
    { id: 'exams', label: 'Exam Seating Plans' }
  ]

  const renderActiveTab = () => {
    switch (tab) {
      case 'students':
        return <StudentsTab />
      case 'teachers':
        return <TeachersTab />
      case 'analysts':
        return <AnalystsTab />
      case 'permissions':
        return <PermissionsTab />
      case 'exams':
        return <ExamsTab />
      default:
        return <StudentsTab />
    }
  }

  return (
    <PageLayout role="admin">
      <PageHeader 
        title="User Management & Registry" 
        description="Configure academic accounts, review courses eligibility ledger records, and manage RBAC scopes."
      />

      {/* Tabs Selector Bar */}
      <div 
        style={{ 
          display: 'flex', 
          borderBottom: 'var(--border-width) solid var(--border-color)', 
          marginBottom: '20px',
          gap: '16px',
          overflowX: 'auto'
        }}
      >
        {tabs.map(t => {
          const isActive = tab === t.id
          return (
            <button
              key={t.id}
              onClick={() => navigate(`/admin/users/${t.id}`)}
              style={{
                padding: '10px 16px',
                fontSize: 'var(--fs-sm)',
                fontWeight: '700',
                color: isActive ? 'var(--primary)' : 'var(--text-muted)',
                borderBottom: isActive ? '2px solid var(--primary)' : '2px solid transparent',
                cursor: 'pointer',
                transition: 'var(--transition-smooth)',
                whiteSpace: 'nowrap'
              }}
              onMouseEnter={e => {
                if (!isActive) e.currentTarget.style.color = 'var(--text-primary)'
              }}
              onMouseLeave={e => {
                if (!isActive) e.currentTarget.style.color = 'var(--text-muted)'
              }}
            >
              {t.label}
            </button>
          )
        })}
      </div>

      {/* Render active tab page */}
      <div>{renderActiveTab()}</div>
    </PageLayout>
  )
}

export default UserManagement
