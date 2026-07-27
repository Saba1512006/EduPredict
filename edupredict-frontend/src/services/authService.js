import api from './api'

export const authService = {
  login: async (email, password) => {
    const response = await api.post('/auth/login', { email, password })
    return response.data
  },
  getCurrentUser: async () => {
    // A stopped backend must not leave protected routes in a permanent
    // \"Verifying secure session\" state.
    const response = await api.get('/auth/me', { timeout: 10000 })
    return response.data
  },
  logout: async (token) => {
    const response = await api.post('/auth/logout', null, {
      headers: token ? { Authorization: 'Bearer ' + token } : undefined,
      timeout: 5000
    })
    return response.data
  }
}
