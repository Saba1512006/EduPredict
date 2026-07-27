import React from 'react'
import Badge from '../ui/Badge'

export function StatusBadge({ status }) {
  const getVariant = () => {
    switch (String(status).toLowerCase()) {
      case 'active':
      case 'cleared':
      case 'success':
      case 'low':
        return 'success'
      case 'inactive':
      case 'pending':
      case 'medium':
        return 'warning'
      case 'failed':
      case 'high':
      case 'error':
        return 'danger'
      default:
        return 'info'
    }
  }

  return <Badge variant={getVariant()}>{status}</Badge>
}

export default StatusBadge
