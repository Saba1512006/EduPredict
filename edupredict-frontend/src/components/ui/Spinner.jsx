import React from 'react'

export function Spinner({ size = 'md', color = 'var(--primary)', className = '' }) {
  const sizePx = size === 'sm' ? '16px' : size === 'lg' ? '40px' : '24px'
  const borderThickness = size === 'sm' ? '2px' : size === 'lg' ? '4px' : '3px'

  return (
    <div
      className={`spinner-spin ${className}`}
      style={{
        width: sizePx,
        height: sizePx,
        border: `${borderThickness} solid var(--border-color)`,
        borderTopColor: color,
        borderRadius: '50%',
        display: 'inline-block',
        verticalAlign: 'middle'
      }}
    />
  )
}

export default Spinner
