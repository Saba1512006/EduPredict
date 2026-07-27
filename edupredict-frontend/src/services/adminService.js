import api from './api'

export const adminService = {
  getDepartments: async () => {
    const response = await api.get('/departments')
    return response.data
  },
  createDepartment: async (data) => {
    const response = await api.post('/departments', data)
    return response.data
  },
  updateDepartment: async (code, data) => {
    const response = await api.patch(`/departments/${encodeURIComponent(code)}`, data)
    return response.data
  },
  setDepartmentStatus: async (code, active) => {
    const response = await api.patch(`/departments/${encodeURIComponent(code)}/status`, { active })
    return response.data
  },
  // Subjects (courses)
  getCourses: async () => {
    const response = await api.get('/courses')
    return response.data
  },
  createCourse: async (data) => {
    const response = await api.post('/courses', data)
    return response.data
  },
  updateCourse: async (code, data) => {
    const response = await api.patch(`/courses/${encodeURIComponent(code)}`, data)
    return response.data
  },
  setCourseStatus: async (code, active) => {
    const response = await api.patch(`/courses/${encodeURIComponent(code)}/status`, { active })
    return response.data
  },
  // Classes (class sections)
  getClassSections: async () => {
    const response = await api.get('/class-sections')
    return response.data
  },
  createClassSection: async (data) => {
    const response = await api.post('/class-sections', data)
    return response.data
  },
  updateClassSection: async (id, data) => {
    const response = await api.patch(`/class-sections/${id}`, data)
    return response.data
  },
  setClassSectionStatus: async (id, active) => {
    const response = await api.patch(`/class-sections/${id}/status`, { active })
    return response.data
  },
  getAcademicTerms: async () => {
    const response = await api.get('/v1/semesters')
    return response.data
  },
  // User Management
  getStudents: async () => {
    const response = await api.get('/users/students')
    return { success: response.data?.status === 'success', data: response.data?.students || [] }
  },
  addStudent: async (studentData) => {
    const response = await api.post('/users/students', studentData)
    return response.data
  },
  updateStudent: async (id, studentData) => {
    const response = await api.put(`/users/${id}`, studentData)
    return response.data
  },
  setUserStatus: async (id, active, reason) => {
    const response = await api.patch(`/users/${id}/status`, { active, reason })
    return response.data
  },
  uploadUserPhoto: async (id, photo) => {
    const form = new FormData()
    form.append('photo', photo)
    const response = await api.post(`/users/${id}/photo`, form, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    return response.data
  },
  getAccountFormOptions: async () => {
    const response = await api.get('/users/form-options')
    return response.data
  },
  validateAccountImport: async (accountType, file) => {
    const form = new FormData()
    form.append('account_type', accountType)
    form.append('file', file)
    const response = await api.post('/users/imports/validate', form, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    return response.data
  },
  confirmAccountImport: async (accountType, file, checksum) => {
    const form = new FormData()
    form.append('account_type', accountType)
    form.append('checksum', checksum)
    form.append('file', file)
    const response = await api.post('/users/imports/confirm', form, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    return response.data
  },
  getStudentLedger: async (studentId) => {
    const response = await api.get(`/v1/enrollments/${studentId}`)
    return response.data
  },
  enrollStudentCourse: async (studentId, enrollmentData) => {
    const response = await api.post(`/v1/enrollments/${studentId}/courses`, enrollmentData)
    return response.data
  },
  updateStudentCourseGrade: async (studentId, courseCode, gradeData) => {
    const response = await api.put(`/v1/enrollments/${studentId}/courses/${courseCode}`, gradeData)
    return response.data
  },

  getTeachers: async () => {
    const response = await api.get('/users/teachers')
    return { success: response.data?.status === 'success', data: response.data?.teachers || [] }
  },
  addTeacher: async (teacherData) => {
    const response = await api.post('/users/teachers', teacherData)
    return response.data
  },
  updateTeacher: async (id, teacherData) => {
    const response = await api.put(`/users/${id}`, teacherData)
    return response.data
  },

  getAnalysts: async () => {
    const response = await api.get('/users/analysts')
    return { success: response.data?.status === 'success', data: response.data?.analysts || [] }
  },
  addAnalyst: async (analystData) => {
    const response = await api.post('/users/analysts', analystData)
    return response.data
  },
  updateAnalyst: async (id, analystData) => {
    const response = await api.put(`/users/${id}`, analystData)
    return response.data
  },

  // Role permissions matrix
  getPermissionsMatrix: async () => {
    const response = await api.get('/v1/permissions/matrix')
    return response.data
  },
  updatePermission: async (role, permission, val) => {
    const response = await api.post('/v1/permissions/update', { role, permission, val })
    return response.data
  },
  createCustomRole: async (roleData) => {
    const response = await api.post('/v1/permissions/roles', roleData)
    return response.data
  },

  // Hadoop cluster operations
  getHadoopStatus: async () => {
    const response = await api.get('/v1/hadoop/status')
    return response.data
  },
  triggerHadoopAction: async (action, data) => {
    const response = await api.post(`/v1/hadoop/actions/${action}`, data)
    return response.data
  },
  getHadoopNodes: async () => {
    const response = await api.get('/v1/hadoop/nodes')
    return response.data
  },

  // ML models registry
  getModelsRegistry: async () => {
    const response = await api.get('/v1/models')
    return response.data
  },
  registerModel: async (modelData) => {
    const response = await api.post('/v1/models', modelData)
    return response.data
  },
  promoteModel: async (modelId, targetStage) => {
    const response = await api.post(`/v1/models/${modelId}/promote`, { stage: targetStage })
    return response.data
  },

  // System statistics and monitoring
  getSystemMetrics: async () => {
    const response = await api.get('/public/platform-overview')
    const overview = response.data?.data
    const recordedValue = (value) => value ?? 'Not recorded'

    return {
      success: response.data?.status === 'success',
      data: {
        enrolledStudents: recordedValue(overview?.statistics?.students_analyzed?.value),
        activeFaculty: 'Not recorded',
        hadoopStatus: overview?.integration?.storage?.label || 'Unavailable',
        predictionsCount: 'Not recorded'
      }
    }
  },
  getAuditTrail: async (params = {}) => {
    const response = await api.get('/audit-logs', { params })
    return response.data
  },
  exportAuditTrailCsv: async (params = {}) => {
    const response = await api.get('/audit-logs/export.csv', {
      params,
      responseType: 'blob'
    })
    return {
      blob: response.data,
      filename: 'edupredict_audit_logs.csv'
    }
  },
  getAuditTrailExportData: async (params = {}) => {
    const response = await api.get('/audit-logs/export-data', { params })
    return response.data
  }
}
