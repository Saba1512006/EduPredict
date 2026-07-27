import React, { useState, useEffect, useRef } from 'react'

export function Dropdown({ trigger, items = [], align = 'right' }) {
  const [isOpen, setIsOpen] = useState(false)
  const dropdownRef = useRef(null)

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <div ref={dropdownRef} style={{ position: 'relative', display: 'inline-block' }}>
      <div onClick={() => setIsOpen(!isOpen)} style={{ cursor: 'pointer' }}>
        {trigger}
      </div>
      {isOpen && (
        <div
          className="fade-in"
          style={{
            position: 'absolute',
            top: '100%',
            [align]: 0,
            marginTop: '6px',
            minWidth: '160px',
            backgroundColor: 'var(--bg-surface)',
            border: 'var(--border-width) solid var(--border-color)',
            borderRadius: 'var(--ctrl-radius)',
            boxShadow: 'var(--shadow-md)',
            zIndex: 100,
            display: 'flex',
            flexDirection: 'column',
            padding: '4px 0'
          }}
        >
          {items.map((item, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setIsOpen(false)
                if (item.onClick) item.onClick()
              }}
              style={{
                width: '100%',
                padding: '8px 16px',
                textAlign: 'left',
                fontSize: 'var(--fs-base)',
                color: item.variant === 'danger' ? 'var(--text-danger)' : 'var(--text-primary)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                transition: 'var(--transition-smooth)'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'var(--bg-hover)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent'
              }}
            >
              {item.icon && <span style={{ display: 'inline-flex' }}>{item.icon}</span>}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default Dropdown
