import api from './api'

export const modelTrainingService = {
  status: async () => (await api.get('/ml-training/status')).data,
  listJobs: async () => (await api.get('/ml-training/jobs')).data,
  getJob: async (jobKey) => (
    await api.get(`/ml-training/jobs/${encodeURIComponent(jobKey)}`)
  ).data,
  train: async ({ datasetId, target, strategy }) => (
    await api.post('/ml-training/jobs', { dataset_id: datasetId, target, strategy })
  ).data,
  listModels: async () => (await api.get('/ml-training/models')).data,
  getModel: async (version) => (
    await api.get(`/ml-training/models/${encodeURIComponent(version)}`)
  ).data,
  downloadArtifact: async (version) => api.get(
    `/ml-training/models/${encodeURIComponent(version)}/artifact`,
    { responseType: 'blob' }
  ),
  activate: async (version) => (
    await api.post(`/ml-training/models/${encodeURIComponent(version)}/activate`)
  ).data
}

export default modelTrainingService
