import React from 'react'

export function Avatar({ name = '', size = 'md', color = 'var(--primary)', className = '', ...props }) {
  const initials = name
    ? name
        .split(' ')
        .filter(Boolean)
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : 'EP'

  const sizePixels = size === 'sm' ? '28px' : size === 'lg' ? '48px' : '36px'
  const fontSize = size === 'sm' ? '11px' : size === 'lg' ? '16px' : '13px'

  return (
    <div
      className={`avatar-circle ${className}`}
      style={{
        width: sizePixels,
        height: sizePixels,
        borderRadius: '50%',
        backgroundColor: color,
        color: '#ffffff',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: '700',
        fontSize: fontSize,
        userSelect: 'none',
        flexShrink: 0
      }}
      {...props}
    >
      {initials}
    </div>
  )
}

export default Avatar
