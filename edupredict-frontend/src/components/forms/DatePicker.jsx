import React, { forwardRef } from 'react'
import Input from '../ui/Input'

export const DatePicker = forwardRef(({ className = '', ...props }, ref) => {
  return (
    <Input
      type="date"
      ref={ref}
      className={className}
      {...props}
    />
  )
})

DatePicker.displayName = 'DatePicker'
export default DatePicker
