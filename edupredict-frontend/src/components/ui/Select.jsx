import React, { forwardRef } from 'react'

export const Select = forwardRef(({ options = [], children, className = '', ...props }, ref) => {
  return (
    <select
      ref={ref}
      className={`form-select ${className}`}
      {...props}
    >
      {children ? children : options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  )
})

Select.displayName = 'Select'
export default Select
