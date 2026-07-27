import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import useVerifiedSession from '../../hooks/useVerifiedSession'


function rolesMatch(requiredRole, userRole) {
  if (requiredRole === 'admin') {
    return userRole === 'admin' || userRole === 'super_admin'
  }
  if (requiredRole === 'analyst') {
    return userRole === 'analyst' || userRole === 'analyst_agent'
  }
  return userRole === requiredRole
}


export function ProtectedRoute({ children, role }) {
  const location = useLocation()
  const { user, token, sessionStatus } = useVerifiedSession()

  if (!token || sessionStatus === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (sessionStatus !== 'verified') {
    return (
      <div role="status" aria-live="polite" style={{ padding: '40px', textAlign: 'center' }}>
        Verifying secure session...
      </div>
    )
  }

  if (role && !rolesMatch(role, user?.role)) {
    return <Navigate to="/403" replace state={{ from: location.pathname }} />
  }

  return children
}

export default ProtectedRoute
