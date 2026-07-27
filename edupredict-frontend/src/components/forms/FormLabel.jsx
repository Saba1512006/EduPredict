import React from 'react'

export function FormLabel({ children, required, htmlFor, hint }) {
  return (
    <label
      htmlFor={htmlFor}
      style={{
        display: 'block',
        fontSize: 'var(--fs-sm)',
        fontWeight: '700',
        color: 'var(--text-primary)',
        marginBottom: '6px'
      }}
    >
      {children}
      {required && <span style={{ color: 'var(--status-high)', marginLeft: '4px' }}>*</span>}
      {hint && <span className="form-label-hint" title={hint} aria-label={hint} tabIndex="0">?</span>}
    </label>
  )
}

export default FormLabel
