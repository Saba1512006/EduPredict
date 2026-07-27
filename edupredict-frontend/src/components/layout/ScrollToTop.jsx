import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useUiStore } from '../../store/uiStore'

export function ScrollToTop() {
  const { pathname } = useLocation()
  const theme = useUiStore((state) => state.theme)

  useEffect(() => {
    // Disable automatic browser scroll restoration
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual'
    }
  }, [])

  useEffect(() => {
    // 1. Reset scroll positions
    const handleScroll = () => {
      window.scrollTo(0, 0)
      document.documentElement.scrollTo(0, 0)
      document.body.scrollTo(0, 0)

      const rootEl = document.getElementById('root')
      if (rootEl) {
        rootEl.scrollTop = 0
      }
    }

    handleScroll()
    const timer = setTimeout(handleScroll, 50)
    const animFrame = requestAnimationFrame(handleScroll)

    // 2. Manage theme dynamically based on route prefix
    const isDashboardRoute = pathname.startsWith('/admin') || 
                             pathname.startsWith('/teacher') || 
                             pathname.startsWith('/student') || 
                             pathname.startsWith('/analyst')

    if (isDashboardRoute) {
      document.documentElement.setAttribute('data-theme', theme)
    } else {
      document.documentElement.setAttribute('data-theme', 'light')
    }

    return () => {
      clearTimeout(timer)
      cancelAnimationFrame(animFrame)
    }
  }, [pathname, theme])

  return null
}

export default ScrollToTop
