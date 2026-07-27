import api from './api'

export const mapReduceService = {
  status: async () => (await api.get('/mapreduce/status')).data,
  listJobs: async () => (await api.get('/mapreduce/jobs')).data,
  getJob: async (jobId) => (await api.get(`/mapreduce/jobs/${encodeURIComponent(jobId)}`)).data,
  createJob: async ({ datasetId, mode }) => (
    await api.post('/mapreduce/jobs', { dataset_id: datasetId, mode })
  ).data,
  getOutput: async (jobId) => (
    await api.get(`/mapreduce/jobs/${encodeURIComponent(jobId)}/output`)
  ).data,
  retryJob: async (jobId) => (
    await api.post(`/mapreduce/jobs/${encodeURIComponent(jobId)}/retry`)
  ).data
}

export default mapReduceService

