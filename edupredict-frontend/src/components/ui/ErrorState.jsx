import React from 'react'
import Button from './Button'

export function ErrorState({ title = 'Network Error', description = 'Failed to load details from the backend server.', onRetry }) {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '40px 20px',
      textAlign: 'center',
      border: 'var(--border-width) solid rgba(216, 90, 48, 0.2)',
      borderRadius: 'var(--card-radius)',
      background: 'rgba(216, 90, 48, 0.04)',
      gap: '12px'
    }}>
      <svg style={{ width: '40px', height: '40px', color: 'var(--status-high)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
      </svg>
      <h4 style={{ margin: 0, fontSize: 'var(--fs-lg)', color: 'var(--text-primary)' }}>{title}</h4>
      <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{description}</p>
      {onRetry && (
        <Button variant="danger" size="sm" onClick={onRetry} style={{ marginTop: '4px' }}>
          Retry Request
        </Button>
      )}
    </div>
  )
}

export default ErrorState
