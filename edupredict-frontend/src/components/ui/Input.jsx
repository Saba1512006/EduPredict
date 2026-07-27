import React, { forwardRef } from 'react'

export const Input = forwardRef(({ className = '', ...props }, ref) => {
  return (
    <input
      ref={ref}
      className={`form-input ${className}`}
      {...props}
    />
  )
})

Input.displayName = 'Input'
export default Input
