import { create } from 'zustand'

export const useNotificationStore = create((set) => ({
  notifications: [],
  unreadCount: 0,

  addNotification: (notification) => set((state) => {
    const newNotif = {
      id: notification.id || `local-${Date.now()}`,
      timestamp: new Date().toISOString(),
      read: false,
      type: 'info',
      ...notification
    }
    if (state.notifications.some(item => item.id === newNotif.id)) return state
    const notifications = [newNotif, ...state.notifications].slice(0, 100)
    return {
      notifications,
      unreadCount: notifications.filter(n => !n.read).length
    }
  }),

  markAsRead: (id) => set((state) => {
    const notifications = state.notifications.map(n => 
      n.id === id ? { ...n, read: true } : n
    )
    return {
      notifications,
      unreadCount: notifications.filter(n => !n.read).length
    }
  }),

  markAllAsRead: () => set((state) => {
    const notifications = state.notifications.map(n => ({ ...n, read: true }))
    return {
      notifications,
      unreadCount: 0
    }
  }),

  clearAll: () => set({ notifications: [], unreadCount: 0 })
}))
