import api from './api'

export const predictionService = {
  students: async () => (await api.get('/predictions/students')).data,
  datasets: async () => (await api.get('/predictions/datasets')).data,
  single: async ({ studentId, features }) => (
    await api.post('/predict/single', { student_id: studentId, features })
  ).data,
  batch: async (datasetId) => (
    await api.post('/predictions/batch', { dataset_id: datasetId })
  ).data,
  history: async () => (await api.get('/predictions/history')).data,
  summary: async () => (await api.get('/predictions/summary')).data,
  alerts: async () => (await api.get('/risk-alerts')).data,
  markRead: async (alertId) => (
    await api.post(`/risk-alerts/${alertId}/read`)
  ).data,
  resolve: async (alertId, resolutionNote) => (
    await api.post(`/risk-alerts/${alertId}/resolve`, { resolution_note: resolutionNote })
  ).data,
  exportCsv: async () => (
    await api.get('/predictions/export.csv', { responseType: 'blob' })
  ).data
}

export default predictionService
