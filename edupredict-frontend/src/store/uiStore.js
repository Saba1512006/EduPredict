import { create } from 'zustand'

const storedTheme = localStorage.getItem('edu_theme')
const initialTheme = storedTheme === 'dark' ? 'dark' : 'light'

const isDashboardPath = window.location.pathname.startsWith('/admin') || 
                        window.location.pathname.startsWith('/teacher') || 
                        window.location.pathname.startsWith('/student') || 
                        window.location.pathname.startsWith('/analyst')

document.documentElement.setAttribute('data-theme', isDashboardPath ? initialTheme : 'light')

export const useUiStore = create((set) => ({
  sidebarCollapsed: false,
  theme: initialTheme,

  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  
  setTheme: (theme) => {
    const nextTheme = theme === 'dark' ? 'dark' : 'light'
    localStorage.setItem('edu_theme', nextTheme)
    document.documentElement.setAttribute('data-theme', nextTheme)
    set({ theme: nextTheme })
  },
  
  toggleTheme: () => set((state) => {
    const nextTheme = state.theme === 'light' ? 'dark' : 'light'
    localStorage.setItem('edu_theme', nextTheme)
    document.documentElement.setAttribute('data-theme', nextTheme)
    return { theme: nextTheme }
  })
}))
