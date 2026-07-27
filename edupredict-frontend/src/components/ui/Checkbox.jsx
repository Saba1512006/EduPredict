import React, { forwardRef } from 'react'

export const Checkbox = forwardRef(({ label, className = '', ...props }, ref) => {
  return (
    <label className="checkbox-container">
      <input
        type="checkbox"
        ref={ref}
        className={`checkbox-input ${className}`}
        {...props}
      />
      {label && <span>{label}</span>}
    </label>
  )
})

Checkbox.displayName = 'Checkbox'
export default Checkbox
