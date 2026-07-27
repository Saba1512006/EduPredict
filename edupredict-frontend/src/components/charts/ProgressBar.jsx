import React from 'react'

export function ProgressBar({ value, max = 100, label, color = 'var(--primary)' }) {
  const percent = Math.min((value / max) * 100, 100)
  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {label && (
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--fs-sm)', fontWeight: '600', color: 'var(--text-main)' }}>
          <span>{label}</span>
          <span>{percent.toFixed(0)}%</span>
        </div>
      )}
      <div style={{ height: '8px', width: '100%', backgroundColor: 'var(--bg-hover)', borderRadius: '4px', overflow: 'hidden' }}>
        <div 
          style={{ 
            height: '100%', 
            width: `${percent}%`, 
            backgroundColor: color, 
            borderRadius: '4px', 
            transition: 'width 0.4s cubic-bezier(0.4, 0, 0.2, 1)' 
          }} 
        />
      </div>
    </div>
  )
}

export default ProgressBar
