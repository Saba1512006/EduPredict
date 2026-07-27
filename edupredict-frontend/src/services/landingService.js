import api from './api'

export const landingService = {
  getOverview: async () => {
    const response = await api.get('/public/platform-overview')
    return response.data
  }
}
