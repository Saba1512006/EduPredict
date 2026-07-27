import React from 'react'

export function FormError({ error }) {
  if (!error) return null
  const message = typeof error === 'string' ? error : error.message

  return (
    <p className="form-error-message" role="alert" aria-live="polite">
      {message}
    </p>
  )
}

export default FormError
