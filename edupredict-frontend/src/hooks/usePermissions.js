import { useAuth } from './useAuth'

export function usePermissions() {
  const { user } = useAuth()

  const hasRole = (roles) => {
    if (!user) return false
    if (Array.isArray(roles)) {
      return roles.includes(user.role)
    }
    return user.role === roles
  }

  const can = (permission) => {
    if (!user) return false
    
    // Admin/super_admin have superuser bypass permissions
    if (user.role === 'admin' || user.role === 'super_admin') {
      return true
    }

    // Default portal routes access checkers
    if (permission === 'access_admin_portal') {
      return user.role === 'admin' || user.role === 'super_admin'
    }
    if (permission === 'access_teacher_portal') {
      return user.role === 'teacher'
    }
    if (permission === 'access_student_portal') {
      return user.role === 'student'
    }
    if (permission === 'access_analyst_portal') {
      return user.role === 'analyst' || user.role === 'analyst_agent'
    }

    // Role specific custom permissions list
    const rolePermissions = {
      teacher: ['view_classes', 'edit_grades', 'log_attendance', 'evaluate_leave'],
      student: ['view_grades', 'request_documents', 'submit_support'],
      analyst: ['explore_data', 'train_models', 'view_hdfs', 'export_reports', 'run_simulations'],
      analyst_agent: ['explore_data', 'train_models', 'view_hdfs', 'export_reports', 'run_simulations']
    }

    const permissions = user.permissions || rolePermissions[user.role] || []
    return permissions.includes(permission)
  }

  return { hasRole, can, role: user?.role }
}
export default usePermissions
