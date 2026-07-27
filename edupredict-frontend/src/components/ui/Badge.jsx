import React from 'react'

export function Badge({ children, variant = 'info', className = '', ...props }) {
  const getBadgeStyle = () => {
    switch (variant) {
      case 'success':
      case 'low':
        return { backgroundColor: 'var(--primary-light)', color: 'var(--status-low)' }
      case 'warning':
      case 'medium':
        return { backgroundColor: 'rgba(186, 117, 23, 0.12)', color: 'var(--status-medium)' }
      case 'danger':
      case 'high':
        return { backgroundColor: 'rgba(216, 90, 48, 0.12)', color: 'var(--status-high)' }
      case 'admin':
        return { backgroundColor: 'rgba(29, 158, 117, 0.12)', color: 'var(--role-admin)' }
      case 'teacher':
        return { backgroundColor: 'rgba(55, 138, 221, 0.12)', color: 'var(--role-teacher)' }
      case 'student':
        return { backgroundColor: 'rgba(127, 119, 221, 0.12)', color: 'var(--role-student)' }
      case 'analyst':
      case 'analyst_agent':
        return { backgroundColor: 'rgba(186, 117, 23, 0.12)', color: 'var(--role-analyst)' }
      default:
        return { backgroundColor: 'var(--bg-hover)', color: 'var(--text-muted)' }
    }
  }

  return (
    <span 
      className={`badge ${className}`} 
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '3px 8px',
        fontSize: '10px',
        fontWeight: '700',
        borderRadius: '12px',
        textTransform: 'uppercase',
        letterSpacing: '0.03em',
        ...getBadgeStyle()
      }}
      {...props}
    >
      {children}
    </span>
  )
}

export default Badge
