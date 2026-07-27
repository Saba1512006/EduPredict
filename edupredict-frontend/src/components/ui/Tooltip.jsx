import React, { useState } from 'react'

export function Tooltip({ children, content, position = 'top' }) {
  const [visible, setVisible] = useState(false)
  if (!content) return children

  const getPositionStyles = () => {
    switch (position) {
      case 'right':
        return { left: '105%', top: '50%', transform: 'translateY(-50%)', marginLeft: '6px' }
      case 'left':
        return { right: '105%', top: '50%', transform: 'translateY(-50%)', marginRight: '6px' }
      case 'bottom':
        return { top: '105%', left: '50%', transform: 'translateX(-50%)', marginTop: '6px' }
      default: // top
        return { bottom: '105%', left: '50%', transform: 'translateX(-50%)', marginBottom: '6px' }
    }
  }

  return (
    <div
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
    >
      {children}
      {visible && (
        <div
          className="fade-in"
          style={{
            position: 'absolute',
            zIndex: 9999,
            backgroundColor: '#16213e',
            color: '#ffffff',
            padding: '4px 8px',
            borderRadius: '4px',
            fontSize: '11px',
            fontWeight: '600',
            whiteSpace: 'nowrap',
            boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
            pointerEvents: 'none',
            ...getPositionStyles()
          }}
        >
          {content}
        </div>
      )}
    </div>
  )
}

export default Tooltip
