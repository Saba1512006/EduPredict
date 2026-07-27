import dashboardService from './dashboardService'
import { useAuthStore } from '../store/authStore'
import { useNotificationStore } from '../store/notificationStore'

let timer = null
let inFlight = false
let cursor = null
let runningToken = null
const listeners = new Set()

function initialCursor() {
  return new Date(Date.now() - 60_000).toISOString()
}

async function poll() {
  if (inFlight || !runningToken || useAuthStore.getState().token !== runningToken) return
  inFlight = true
  try {
    const response = await dashboardService.getEvents({ after: cursor || initialCursor() })
    const payload = response.data
    cursor = payload?.next_cursor || new Date().toISOString()
    const events = payload?.events || []
    events.forEach((event) => {
      useNotificationStore.getState().addNotification({
        id: event.id,
        type: event.severity || 'info',
        message: event.message,
        title: event.title,
        timestamp: event.occurred_at,
        actionUrl: event.action_url,
        source: 'backend_event'
      })
    })
    if (events.length) listeners.forEach((listener) => listener(events))
    if (!runningToken) return
    const nextMs = Math.max(5, Number(payload?.next_poll_seconds || 15)) * 1000
    if (timer) clearTimeout(timer)
    timer = setTimeout(poll, nextMs)
  } catch (error) {
    const status = error.response?.status
    if (status === 401 || status === 403) {
      realtimeService.disconnect()
      return
    }
    if (timer) clearTimeout(timer)
    timer = setTimeout(poll, 30_000)
  } finally {
    inFlight = false
  }
}

export const realtimeService = {
  connect: () => {
    const token = useAuthStore.getState().token
    if (!token) return
    if (runningToken === token && timer) return
    realtimeService.disconnect()
    runningToken = token
    cursor = initialCursor()
    poll()
  },

  disconnect: () => {
    if (timer) clearTimeout(timer)
    timer = null
    runningToken = null
    cursor = null
    inFlight = false
  },

  subscribe: (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },

  pollNow: () => poll()
}

export default realtimeService
