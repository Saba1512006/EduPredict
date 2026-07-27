import React, { forwardRef } from 'react'

export const Textarea = forwardRef(({ className = '', ...props }, ref) => {
  return (
    <textarea
      ref={ref}
      className={`form-textarea ${className}`}
      {...props}
    />
  )
})

Textarea.displayName = 'Textarea'
export default Textarea
