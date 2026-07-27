import React from 'react'

export function HeatmapChart({ rows = [], cols = [], getValue = (row, col) => 0 }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', overflowX: 'auto', padding: '10px 0' }}>
      {/* Column Headers */}
      <div style={{ display: 'flex', gap: '8px' }}>
        <div style={{ width: '90px', flexShrink: 0 }} />
        {cols.map((col, idx) => (
          <div 
            key={idx} 
            style={{ 
              flex: 1, 
              textAlign: 'center', 
              fontSize: '10px', 
              color: 'var(--text-muted)', 
              minWidth: '45px', 
              fontWeight: '700',
              textTransform: 'uppercase',
              letterSpacing: '0.02em'
            }}
          >
            {col}
          </div>
        ))}
      </div>

      {/* Grid Rows */}
      {rows.map((row, rIdx) => (
        <div key={rIdx} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div 
            style={{ 
              width: '90px', 
              flexShrink: 0, 
              fontSize: '11px', 
              color: 'var(--text-main)', 
              fontWeight: '600', 
              textOverflow: 'ellipsis', 
              overflow: 'hidden', 
              whiteSpace: 'nowrap' 
            }}
          >
            {row}
          </div>
          {cols.map((col, cIdx) => {
            const val = getValue(row, col)
            // Map values to colors using HSL for smooth, elegant gradients
            // e.g. green for high clear, red for high dropout
            const percentage = Math.min(Math.max(val, 0), 100)
            const colorRatio = percentage / 100
            
            // HSL: 150 (teal) is brand primary. Let's do scale from clear (transparent teal) to solid teal
            const backgroundColor = `rgba(29, 158, 117, ${0.1 + colorRatio * 0.9})`
            const textColor = colorRatio > 0.55 ? '#ffffff' : 'var(--text-primary)'

            return (
              <div
                key={cIdx}
                title={`${row} x ${col}: ${percentage}%`}
                style={{
                  flex: 1,
                  height: '32px',
                  minWidth: '45px',
                  backgroundColor,
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '11px',
                  fontWeight: '700',
                  color: textColor,
                  transition: 'var(--transition-smooth)',
                  cursor: 'pointer',
                  border: '0.5px solid var(--border-color)',
                  position: 'relative'
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.transform = 'scale(1.08)'
                  e.currentTarget.style.boxShadow = 'var(--shadow-md)'
                  e.currentTarget.style.zIndex = 2
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.transform = 'scale(1)'
                  e.currentTarget.style.boxShadow = 'none'
                  e.currentTarget.style.zIndex = 1
                }}
              >
                {percentage}%
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

export default HeatmapChart
