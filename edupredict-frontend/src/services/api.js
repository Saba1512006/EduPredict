import axios from 'axios'
import { useAuthStore } from '../store/authStore'

export function resolveApiBaseUrl(value) {
  const configuredApiUrl = (value || 'http://localhost:5000').trim().replace(/\/+$/, '')
  return /\/api$/i.test(configuredApiUrl)
    ? configuredApiUrl
    : `${configuredApiUrl}/api`
}

export const API_BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_URL)

const api = axios.create({
  baseURL: API_BASE_URL
})

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
}, (error) => {
  return Promise.reject(error)
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      useAuthStore.getState().logout()
      // If we are not already on the login or landing page, redirect to login
      if (window.location.pathname !== '/login' && window.location.pathname !== '/') {
        window.location.href = '/login'
      }
    } else if (
      error.response?.status === 403 &&
      window.location.pathname !== '/403' &&
      !error.config?.url?.includes('/auth/login')
    ) {
      window.location.href = '/403'
    }
    return Promise.reject(error)
  }
)

export default api
