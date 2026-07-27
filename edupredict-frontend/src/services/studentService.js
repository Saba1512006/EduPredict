import api from './api'

export const studentService = {
  getProfile: async () => {
    const response = await api.get('/v1/student/profile')
    return response.data
  },
  getCourses: async () => {
    const response = await api.get('/v1/student/courses')
    return response.data
  },
  getAttendance: async () => {
    const response = await api.get('/v1/student/attendance')
    return response.data
  },
  getGrades: async () => {
    const response = await api.get('/v1/student/grades')
    return response.data
  },
  getPredictiveInsights: async () => {
    const response = await api.get('/v1/student/predictive-insights')
    return response.data
  },
  getAssignments: async () => {
    const response = await api.get('/v1/student/assignments')
    return response.data
  },
  getDocumentRequests: async () => {
    const response = await api.get('/v1/student/document-requests')
    return response.data
  },
  createDocumentRequest: async (requestData) => {
    const response = await api.post('/v1/student/document-requests', requestData)
    return response.data
  },
  submitSupportFeedback: async (feedbackData) => {
    const response = await api.post('/v1/student/support-feedback', feedbackData)
    return response.data
  }
}
