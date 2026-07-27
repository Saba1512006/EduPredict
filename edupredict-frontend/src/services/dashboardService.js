import api from './api'

const rolePath = {
  super_admin: 'admin',
  admin: 'admin',
  faculty_teacher: 'teacher',
  teacher: 'teacher',
  student: 'student',
  analyst: 'analyst',
  analyst_agent: 'analyst'
}

const dashboardService = {
  normalizeRole: (role) => rolePath[role] || role,

  getDashboard: async (role) => {
    const normalized = rolePath[role] || role
    const response = await api.get(`/dashboards/${normalized}`)
    return response.data
  },

  getEvents: async ({ after, limit = 50 } = {}) => {
    const response = await api.get('/dashboard/events', { params: { after, limit } })
    return response.data
  }
}

export default dashboardService
