import api from './api'

export const teacherService = {
  getClasses: async () => {
    const response = await api.get('/v1/teacher/classes')
    return response.data
  },
  getClassRoster: async (classId) => {
    const response = await api.get(`/v1/teacher/classes/${classId}/roster`)
    return response.data
  },
  getAttendance: async (classId, date) => {
    const response = await api.get('/v1/teacher/attendance', { params: { classId, date } })
    return response.data
  },
  saveAttendance: async (attendanceData) => {
    const response = await api.post('/v1/teacher/attendance', attendanceData)
    return response.data
  },
  getGradebook: async (classId) => {
    const response = await api.get(`/v1/teacher/gradebook/${classId}`)
    return response.data
  },
  updateGrade: async (gradeData) => {
    const response = await api.post('/v1/teacher/gradebook/update', gradeData)
    return response.data
  },
  getAssignments: async (classId) => {
    const response = await api.get('/v1/teacher/assignments', { params: { classId } })
    return response.data
  },
  createAssignment: async (assignmentData) => {
    const response = await api.post('/v1/teacher/assignments', assignmentData)
    return response.data
  },
  getMLInsights: async (classId) => {
    const response = await api.get(`/v1/teacher/insights/${classId}`)
    return response.data
  },
  getLeaveReviews: async () => {
    const response = await api.get('/v1/teacher/leave-reviews')
    return response.data
  },
  approveLeaveReview: async (id, decision) => {
    const response = await api.post(`/v1/teacher/leave-reviews/${id}/decision`, { decision })
    return response.data
  }
}
