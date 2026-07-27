import React from 'react'

export function PageHeader({ title, description, actions }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '20px',
        gap: '16px',
        flexWrap: 'wrap'
      }}
    >
      <div>
        <h1 style={{ margin: 0, fontSize: 'var(--fs-2xl)', color: 'var(--text-primary)' }}>{title}</h1>
        {description && (
          <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)', fontSize: 'var(--fs-sm)', fontWeight: '500' }}>
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {actions}
        </div>
      )}
    </div>
  )
}

export default PageHeader
