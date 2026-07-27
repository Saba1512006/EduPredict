export const hasPermission = (user, permission) => {
  if (!user) return false
  if (user.role === 'admin' || user.role === 'super_admin') return true

  const defaultRolePermissions = {
    teacher: ['view_classes', 'edit_grades', 'log_attendance', 'evaluate_leave'],
    student: ['view_grades', 'request_documents', 'submit_support'],
    analyst: ['explore_data', 'train_models', 'view_hdfs', 'export_reports', 'run_simulations'],
    analyst_agent: ['explore_data', 'train_models', 'view_hdfs', 'export_reports', 'run_simulations']
  }

  const permissions = user.permissions || defaultRolePermissions[user.role] || []
  return permissions.includes(permission)
}

export const isAuthorizedForPortal = (user, portalRole) => {
  if (!user) return false
  if (user.role === 'admin' || user.role === 'super_admin') return true
  if (portalRole === 'analyst') return user.role === 'analyst' || user.role === 'analyst_agent'
  return user.role === portalRole
}
