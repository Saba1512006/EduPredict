import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { dashboardPathForRole, navigationLabelForPath } from '../../navigation/navigationConfig'

export function Breadcrumb() {
  const location = useLocation()
  const { user } = useAuth()
  const dashboardPath = dashboardPathForRole(user?.role)
  const isDashboard = location.pathname === dashboardPath
  const isRoster = /^\/teacher\/classes\/[^/]+\/roster$/.test(location.pathname)
  const currentLabel = navigationLabelForPath(user?.role, location.pathname)

  return (
    <nav className="authenticated-breadcrumb" aria-label="Breadcrumb">
      {isDashboard ? <span aria-current="page">Dashboard</span> : (
        <>
          <Link to={dashboardPath}>Dashboard</Link>
          <span aria-hidden="true">/</span>
          {isRoster && <><Link to="/teacher/classes">My Students</Link><span aria-hidden="true">/</span></>}
          <span aria-current="page">{currentLabel}</span>
        </>
      )}
    </nav>
  )
}

export default Breadcrumb
