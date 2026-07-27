import React, { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { IconMenu2, IconX } from '@tabler/icons-react'
import useVerifiedSession from '../../hooks/useVerifiedSession'
import { dashboardPathForRole, normalizeRole } from '../../navigation/navigationConfig'

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/about', label: 'About' },
  { to: '/features', label: 'Features' },
  { to: '/demo', label: 'Demo' },
  { to: '/architecture', label: 'Architecture' },
  { to: '/contact', label: 'Contact' }
]

const dashboardLabels = {
  admin: 'Administrator Dashboard',
  analyst: 'Analyst Dashboard',
  teacher: 'Teacher Dashboard',
  student: 'Student Dashboard'
}

export function PublicHeader() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, token, sessionStatus, isVerified } = useVerifiedSession()
  const [menuOpen, setMenuOpen] = useState(false)

  const closeMenu = () => setMenuOpen(false)
  const dashboardPath = dashboardPathForRole(user?.role)
  const normalizedRole = normalizeRole(user?.role)
  const sessionChecking = Boolean(token && sessionStatus !== 'verified')
  const openPortal = () => { closeMenu(); navigate(isVerified ? dashboardPath : '/login') }
  const goTo = (path) => { closeMenu(); navigate(path) }

  return (
    <header className="landing-header">
      <a className="landing-brand" href="/" onClick={(event) => { event.preventDefault(); goTo('/') }} aria-label="EduPredict home">
        <img src="/logo.svg" alt="EduPredict" />
      </a>

      <button
        className="landing-menu-button"
        type="button"
        aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
        aria-expanded={menuOpen}
        aria-controls="landing-navigation"
        onClick={() => setMenuOpen((current) => !current)}
      >
        {menuOpen ? <IconX aria-hidden="true" /> : <IconMenu2 aria-hidden="true" />}
      </button>

      <nav
        id="landing-navigation"
        className={`landing-navigation ${menuOpen ? 'is-open' : ''}`}
        aria-label="Primary navigation"
      >
        {NAV_LINKS.map((link) => (
          <a
            key={link.to}
            href={link.to}
            className={location.pathname === link.to ? 'is-active' : ''}
            aria-current={location.pathname === link.to ? 'page' : undefined}
            onClick={(event) => { event.preventDefault(); goTo(link.to) }}
          >
            {link.label}
          </a>
        ))}
        <button className="landing-button landing-button-primary landing-header-cta" type="button" onClick={openPortal} disabled={sessionChecking}>
          {sessionChecking ? 'Verifying session…' : isVerified ? (dashboardLabels[normalizedRole] || 'Return to Dashboard') : 'Access Portal'}
        </button>
      </nav>
    </header>
  )
}

export default PublicHeader
