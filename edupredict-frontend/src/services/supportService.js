import api from './api'

export const supportService = {
  async listRequests() {
    const response = await api.get('/support/requests')
    return response.data?.data || []
  },

  async createRequest(payload) {
    const response = await api.post('/support/requests', payload)
    return response.data
  },

  async updateRequestStatus(id, status) {
    const response = await api.patch(`/support/requests/${id}`, { status })
    return response.data
  }
}

export default supportService
