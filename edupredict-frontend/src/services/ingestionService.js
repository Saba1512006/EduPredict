import api from './api'

function filenameFromDisposition(disposition, fallback) {
  const match = disposition?.match(/filename="?([^";]+)"?/i)
  return match?.[1] || fallback
}

export const ingestionService = {
  validateDataset: async (file, metadata = {}) => {
    const body = new FormData()
    body.append('file', file)
    body.append('source_type', metadata.sourceType || 'csv_upload')
    if (metadata.changeLog?.trim()) body.append('change_log', metadata.changeLog.trim())
    const response = await api.post('/datasets/validate', body, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    return response.data
  },

  validateDatasetBatch: async (files, metadata = {}) => {
    const body = new FormData()
    files.forEach((file) => body.append('files', file))
    body.append('source_type', metadata.sourceType || 'csv_upload')
    if (metadata.changeLog?.trim()) body.append('change_log', metadata.changeLog.trim())
    const response = await api.post('/datasets/validate-batch', body, {
      headers: { 'Content-Type': 'multipart/form-data' },
      validateStatus: (status) => (status >= 200 && status < 300) || status === 207
    })
    return response.data
  },

  listDatasets: async (params = {}) => {
    const response = await api.get('/datasets', { params })
    return response.data
  },

  getDataset: async (datasetId) => {
    const response = await api.get(`/datasets/${datasetId}`)
    return response.data
  },

  listIngestionJobs: async (params = {}) => {
    const response = await api.get('/ingestion-jobs', { params })
    return response.data
  },

  getIngestionJob: async (jobId) => {
    const response = await api.get(`/ingestion-jobs/${jobId}`)
    return response.data
  },

  confirmIngestion: async (jobId) => {
    const response = await api.post(`/ingestion-jobs/${jobId}/confirm`)
    return response.data
  },

  getRejectedRows: async (jobId) => {
    const response = await api.get(`/ingestion-jobs/${jobId}/rejected-rows`)
    return response.data
  },

  downloadRejectedRows: async (jobId) => {
    const response = await api.get(`/ingestion-jobs/${jobId}/rejected-rows.csv`, {
      responseType: 'blob'
    })
    return {
      blob: response.data,
      filename: filenameFromDisposition(
        response.headers['content-disposition'],
        `rejected_rows_job_${jobId}.csv`
      )
    }
  }
}

export default ingestionService
