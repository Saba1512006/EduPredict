import React from 'react'

export function Skeleton({ width = '100%', height = '16px', borderRadius = '4px', className = '' }) {
  return (
    <div
      className={`skeleton-pulse ${className}`}
      style={{
        width,
        height,
        borderRadius,
        display: 'block'
      }}
    />
  )
}

export default Skeleton
