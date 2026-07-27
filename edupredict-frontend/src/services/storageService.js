import api from './api'

function filenameFromDisposition(disposition, fallback) {
  const match = disposition?.match(/filename="?([^";]+)"?/i)
  return match?.[1] || fallback
}

export const storageService = {
  getStatus: async (refresh = false) => {
    const response = await api.get('/storage/status', {
      params: refresh ? { refresh: true } : undefined
    })
    return response.data
  },

  browse: async (path = '/') => {
    const response = await api.get('/storage/browse', { params: { path } })
    return response.data
  },

  getMetrics: async (path = '/') => {
    const response = await api.get('/storage/metrics', { params: { path } })
    return response.data
  },

  getTree: async (path = '/', depth = 2) => {
    const response = await api.get('/storage/tree', { params: { path, depth } })
    return response.data
  },

  getFileStatus: async (path) => {
    const response = await api.get('/storage/file-status', { params: { path } })
    return response.data
  },

  download: async (path) => {
    const response = await api.get('/storage/download', {
      params: { path },
      responseType: 'blob'
    })
    return {
      blob: response.data,
      filename: filenameFromDisposition(
        response.headers['content-disposition'],
        path.split('/').filter(Boolean).at(-1) || 'stored-file'
      )
    }
  },

  createDirectory: async (path) => {
    const response = await api.post('/storage/directories', { path })
    return response.data
  },

  upload: async (file, path) => {
    const body = new FormData()
    body.append('file', file)
    body.append('path', path)
    const response = await api.post('/storage/upload', body)
    return response.data
  },

  move: async (source, destination) => {
    const response = await api.post('/storage/move', { source, destination })
    return response.data
  },

  delete: async (path, recursive = false) => {
    const response = await api.delete('/storage/path', {
      params: { path, recursive }
    })
    return response.data
  },

  retryDatasetStorage: async (datasetId, file = null) => {
    if (file) {
      const body = new FormData()
      body.append('file', file)
      const response = await api.post(`/datasets/${datasetId}/retry-storage`, body)
      return response.data
    }
    const response = await api.post(`/datasets/${datasetId}/retry-storage`)
    return response.data
  }
}

export default storageService
