import React from 'react'

export function EmptyState({ title = 'No data found', description = 'There is currently no information to show in this view.', action, icon }) {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '48px 24px',
      textAlign: 'center',
      border: '1px dashed var(--border-color)',
      borderRadius: 'var(--card-radius)',
      background: 'var(--bg-surface)',
      gap: '12px'
    }}>
      {icon ? (
        <div style={{ color: 'var(--text-muted)' }}>{icon}</div>
      ) : (
        <svg style={{ width: '48px', height: '48px', color: 'var(--text-muted)' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 13.5h3.86a2.25 2.25 0 012.008 1.24l.885 1.77a2.25 2.25 0 002.007 1.24h1.98a2.25 2.25 0 002.007-1.24l.885-1.77a2.25 2.25 0 012.007-1.24h3.86m-18 0h18" />
        </svg>
      )}
      <h4 style={{ margin: 0, fontSize: 'var(--fs-lg)', color: 'var(--text-primary)' }}>{title}</h4>
      <p style={{ margin: 0, maxWith: '320px', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', lineHeight: '1.4' }}>{description}</p>
      {action && <div style={{ marginTop: '8px' }}>{action}</div>}
    </div>
  )
}

export default EmptyState
