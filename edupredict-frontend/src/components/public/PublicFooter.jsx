import React from 'react'
import { useNavigate } from 'react-router-dom'
import useVerifiedSession from '../../hooks/useVerifiedSession'
import { dashboardPathForRole } from '../../navigation/navigationConfig'

export function PublicFooter() {
  const navigate = useNavigate()
  const { user, isVerified } = useVerifiedSession()
  const dashboardPath = dashboardPathForRole(user?.role)
  const openPortal = () => navigate(isVerified ? dashboardPath : '/login')

  return (
    <footer className="landing-footer" id="privacy">
      <div className="landing-footer-main">
        <a className="landing-brand is-footer" href="/" onClick={(event) => { event.preventDefault(); navigate('/') }} aria-label="EduPredict home">
          <img src="/logo.svg" alt="EduPredict" />
        </a>
        <p>Educational big-data analytics for transparent, human-reviewed student support.</p>
        <nav aria-label="Footer navigation">
          <a href="/" onClick={(event) => { event.preventDefault(); navigate('/') }}>Home</a>
          <a href="/about" onClick={(event) => { event.preventDefault(); navigate('/about') }}>About</a>
          <a href="/features" onClick={(event) => { event.preventDefault(); navigate('/features') }}>Features</a>
          <a href="/demo" onClick={(event) => { event.preventDefault(); navigate('/demo') }}>Demo</a>
          <a href="/architecture" onClick={(event) => { event.preventDefault(); navigate('/architecture') }}>Architecture</a>
          <a href="/contact" onClick={(event) => { event.preventDefault(); navigate('/contact') }}>Contact</a>
          <button type="button" onClick={openPortal}>{isVerified ? 'Return to Dashboard' : 'Sign In'}</button>
        </nav>
      </div>
      <div className="landing-privacy-notice">
        <strong>Privacy notice</strong>
        <p>This academic project uses synthetic educational data. Do not upload sensitive real student records without institutional approval and a completed security review.</p>
      </div>
      <div className="landing-footer-meta">
        <span>Python · Flask · React · SQLite · scikit-learn</span>
        <span>EduPredict v0.1.0 · © 2026</span>
      </div>
    </footer>
  )
}

export default PublicFooter
