import React from 'react'

export function TrendArrow({ up }) {
  return (
    <span style={{ display: 'inline-flex', fontSize: '12px', fontWeight: '800' }}>
      {up ? '↑' : '↓'}
    </span>
  )
}

export default TrendArrow
