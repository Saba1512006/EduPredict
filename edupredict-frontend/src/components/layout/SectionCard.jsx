import React from 'react'

export function SectionCard({ title, actions, children, className = '', style = {} }) {
  return (
    <div className={`card ${className}`} style={{ display: 'flex', flexDirection: 'column', gap: '16px', ...style }}>
      {(title || actions) && (
        <div 
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: 'var(--border-width) solid var(--border-color)',
            paddingBottom: '12px',
            flexWrap: 'wrap',
            gap: '8px'
          }}
        >
          {title && (
            <h3 style={{ margin: 0, fontSize: 'var(--fs-md)', color: 'var(--text-primary)', fontWeight: '750' }}>
              {title}
            </h3>
          )}
          {actions && (
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              {actions}
            </div>
          )}
        </div>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  )
}

export default SectionCard
