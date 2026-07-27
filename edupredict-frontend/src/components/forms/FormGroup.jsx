import React from 'react'

export function FormGroup({ children, style = {}, className = '' }) {
  return (
    <div className={className} style={{ display: 'flex', flexDirection: 'column', marginBottom: '16px', ...style }}>
      {children}
    </div>
  )
}

export default FormGroup
