import React, { useState } from 'react'
import SectionCard from '../../../components/layout/SectionCard'
import Button from '../../../components/ui/Button'
import Checkbox from '../../../components/ui/Checkbox'
import showToast from '../../../components/ui/Toast'
import Input from '../../../components/ui/Input'
import FormGroup from '../../../components/forms/FormGroup'
import FormLabel from '../../../components/forms/FormLabel'
import Modal from '../../../components/ui/Modal'

export function PermissionsTab() {
  const [matrix, setMatrix] = useState({
    admin: ['view_classes', 'edit_grades', 'log_attendance', 'evaluate_leave', 'request_documents', 'submit_support', 'explore_data', 'train_models', 'view_hdfs', 'run_simulations'],
    teacher: ['view_classes', 'edit_grades', 'log_attendance', 'evaluate_leave'],
    student: ['view_grades', 'request_documents', 'submit_support'],
    analyst: ['explore_data', 'train_models', 'view_hdfs', 'run_simulations']
  })

  const [customRoles, setCustomRoles] = useState([])
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false)
  const [newRoleName, setNewRoleName] = useState('')
  const [newRoleDesc, setNewRoleDesc] = useState('')

  const permissionLabels = {
    view_classes: 'View Classes',
    edit_grades: 'Update Grade Registry',
    log_attendance: 'Submit Attendance logs',
    evaluate_leave: 'Approve Leaves',
    request_documents: 'Request Official Documents',
    submit_support: 'File Support Tickets',
    explore_data: 'Studio Data Exploration',
    train_models: 'Model Registry Training',
    view_hdfs: 'HDFS File Browse',
    run_simulations: 'What-If Simulations'
  }

  const handleToggle = (role, permission) => {
    const hasPerm = matrix[role]?.includes(permission)
    setMatrix(prev => {
      const updatedPerms = hasPerm
        ? prev[role].filter(p => p !== permission)
        : [...(prev[role] || []), permission]
      
      return {
        ...prev,
        [role]: updatedPerms
      }
    })
    
    showToast.success(`Updated permission "${permissionLabels[permission]}" for role "${role}".`)
  }

  const handleCreateCustomRole = (e) => {
    e.preventDefault()
    if (!newRoleName) return
    const key = newRoleName.toLowerCase().replace(/\s+/g, '_')
    
    setMatrix(prev => ({
      ...prev,
      [key]: []
    }))
    setCustomRoles(prev => [...prev, { key, name: newRoleName, desc: newRoleDesc }])
    setIsRoleModalOpen(false)
    setNewRoleName('')
    setNewRoleDesc('')
    showToast.success(`Custom role "${newRoleName}" created successfully.`)
  }

  const roles = [
    { key: 'admin', label: 'Admin' },
    { key: 'teacher', label: 'Teacher' },
    { key: 'student', label: 'Student' },
    { key: 'analyst', label: 'Analyst' },
    ...customRoles.map(cr => ({ key: cr.key, label: cr.name }))
  ]

  return (
    <div>
      <SectionCard 
        title="Role-Based Access Control Matrix"
        actions={
          <Button onClick={() => setIsRoleModalOpen(true)} size="sm">
            Create Custom Role
          </Button>
        }
      >
        <div style={{ overflowX: 'auto', padding: '10px 0' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 'var(--fs-base)' }}>
            <thead>
              <tr style={{ borderBottom: 'var(--border-width) solid var(--border-color)', backgroundColor: 'var(--bg-hover)' }}>
                <th style={{ padding: '12px 16px', fontWeight: '750', minWidth: '200px' }}>Permission Action</th>
                {roles.map(r => (
                  <th key={r.key} style={{ padding: '12px 16px', fontWeight: '750', textAlign: 'center', minWidth: '100px' }}>
                    {r.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.keys(permissionLabels).map(perm => (
                <tr key={perm} style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}>
                  <td style={{ padding: '12px 16px', fontWeight: '600' }}>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span>{permissionLabels[perm]}</span>
                      <code style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{perm}</code>
                    </div>
                  </td>
                  {roles.map(r => {
                    const isChecked = matrix[r.key]?.includes(perm) || false
                    const isDisabled = r.key === 'admin' // Admins bypass RBAC
                    return (
                      <td key={r.key} style={{ padding: '12px 16px', textAlign: 'center' }}>
                        <Checkbox 
                          checked={isChecked} 
                          disabled={isDisabled}
                          onChange={() => handleToggle(r.key, perm)} 
                        />
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Custom Role Modal */}
      <Modal isOpen={isRoleModalOpen} onClose={() => setIsRoleModalOpen(false)} title="Create Custom Security Role">
        <form onSubmit={handleCreateCustomRole} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <FormGroup>
            <FormLabel required>Role Name</FormLabel>
            <Input 
              placeholder="e.g. Department Head" 
              value={newRoleName} 
              onChange={e => setNewRoleName(e.target.value)} 
              required 
            />
          </FormGroup>
          <FormGroup>
            <FormLabel>Description</FormLabel>
            <Input 
              placeholder="e.g. Can view grades and approve leave requests" 
              value={newRoleDesc} 
              onChange={e => setNewRoleDesc(e.target.value)} 
            />
          </FormGroup>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
            <Button variant="secondary" size="sm" onClick={() => setIsRoleModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm">
              Create Role
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

export default PermissionsTab
