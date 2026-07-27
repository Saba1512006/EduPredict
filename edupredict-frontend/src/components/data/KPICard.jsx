import React from 'react'
import TrendArrow from './TrendArrow'

export function KPICard({ label, value, trend, trendUp, color, onClick }) {
  return (
    <div 
      className="kpi-card" 
      onClick={onClick} 
      style={{ 
        cursor: onClick ? 'pointer' : 'default',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      <p className="kpi-label">{label}</p>
      <p className="kpi-value" style={{ color: color || 'var(--text-primary)' }}>
        {value}
      </p>
      {trend && (
        <p 
          className="kpi-trend" 
          style={{ 
            color: trendUp ? 'var(--text-success)' : 'var(--text-danger)',
            fontSize: 'var(--fs-xs)',
            fontWeight: '700',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '2px',
            marginTop: '4px'
          }}
        >
          <TrendArrow up={trendUp} />
          <span>{trend}</span>
        </p>
      )}
    </div>
  )
}

export default KPICard
