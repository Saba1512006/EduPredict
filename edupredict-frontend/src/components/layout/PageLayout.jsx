import React from 'react'
import { useLocation } from 'react-router-dom'
import AdvisorChatbot from '../ui/AdvisorChatbot'
import useRealtime from '../../hooks/useRealtime'
import Sidebar from './Sidebar'
import TopHeader from './TopHeader'
import { useUiStore } from '../../store/uiStore'
import './AuthenticatedLayout.css'

export function PageLayout({ children, role }) {
  useRealtime()
  const theme = useUiStore((state) => state.theme)

  React.useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  const location = useLocation()
  const mainRef = React.useRef(null)

  React.useEffect(() => {
    const resetScroll = () => {
      if (mainRef.current) {
        mainRef.current.scrollTop = 0
      }
    }

    resetScroll()
    const timer = setTimeout(resetScroll, 50)
    const animFrame = requestAnimationFrame(resetScroll)

    return () => {
      clearTimeout(timer)
      cancelAnimationFrame(animFrame)
    }
  }, [location.pathname])

  const [mobileOpen, setMobileOpen] = React.useState(false)
  const [collapsed, setCollapsed] = React.useState(() => localStorage.getItem('edu_sidebar_collapsed') === 'true')

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      const next = !current
      localStorage.setItem('edu_sidebar_collapsed', String(next))
      return next
    })
  }

  React.useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [])

  return (
    <div className="authenticated-layout">
      <Sidebar
        role={role}
        open={mobileOpen}
        collapsed={collapsed}
        onClose={() => setMobileOpen(false)}
        onToggleCollapsed={toggleCollapsed}
      />
      {mobileOpen && (
        <button
          type="button"
          className="authenticated-sidebar-overlay"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
        />
      )}
      <div className="authenticated-content-shell">
        <TopHeader onOpenMenu={() => setMobileOpen(true)} />
        <main className="authenticated-main fade-in" ref={mainRef}>
          <div className="authenticated-content-container">{children}</div>
          <AdvisorChatbot />
        </main>
      </div>
    </div>
  )
}

export default PageLayout
