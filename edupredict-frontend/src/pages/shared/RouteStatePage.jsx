import React from 'react'
import { useNavigate } from 'react-router-dom'
import { IconArrowLeft, IconLock, IconWorld } from '@tabler/icons-react'
import Button from '../../components/ui/Button'
import PageLayout from '../../components/layout/PageLayout'
import useVerifiedSession from '../../hooks/useVerifiedSession'
import { dashboardPathForRole, normalizeRole } from '../../navigation/navigationConfig'

function RouteStateContent({ denied = false }) {
  const navigate = useNavigate()
  const { user, token, sessionStatus, isVerified } = useVerifiedSession()
  const checking = Boolean(token && sessionStatus !== 'verified')
  const dashboardPath = dashboardPathForRole(user?.role)
  const content = (
    <section className="route-state-page" aria-labelledby="route-state-title">
      <div className="route-state-icon" aria-hidden="true">{denied ? <IconLock /> : '404'}</div>
      <p>{denied ? 'Access restricted' : 'Page not found'}</p>
      <h1 id="route-state-title">{denied ? 'You do not have permission to view this page.' : 'This route is not part of the active EduPredict demonstration.'}</h1>
      <span>{denied ? 'Your session is still active. Use an authorized page or return to your dashboard.' : 'The link may be outdated or the legacy page may have been removed from active navigation.'}</span>
      <div className="route-state-actions">
        {isVerified && <Button onClick={() => navigate(dashboardPath)}><IconArrowLeft size={18} /> Return to Dashboard</Button>}
        <Button variant="secondary" onClick={() => navigate('/')}><IconWorld size={18} /> View Main Website</Button>
        {!checking && !isVerified && <Button onClick={() => navigate('/login')}>Sign In</Button>}
      </div>
    </section>
  )

  if (checking) return <div role="status" className="route-state-loading">Verifying secure session...</div>
  if (isVerified) return <PageLayout role={normalizeRole(user?.role)}>{content}</PageLayout>
  return <div className="route-state-public-shell">{content}</div>
}

export function NotFoundPage() { return <RouteStateContent /> }
export function AccessDeniedPage() { return <RouteStateContent denied /> }

export default NotFoundPage
