import React from 'react'
import {
  ScatterChart as RechartsScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts'

export function ScatterChart({ data = [], xKey = 'x', yKey = 'y', xLabel = 'X', yLabel = 'Y', color = 'var(--primary)', height = 260 }) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <RechartsScatterChart margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
          <XAxis type="number" dataKey={xKey} name={xLabel} stroke="var(--text-muted)" fontSize={11} tickLine={false} />
          <YAxis type="number" dataKey={yKey} name={yLabel} stroke="var(--text-muted)" fontSize={11} tickLine={false} />
          <Tooltip
            cursor={{ strokeDasharray: '3 3' }}
            contentStyle={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--ctrl-radius)',
              fontSize: '12px',
              boxShadow: 'var(--shadow-md)'
            }}
          />
          <Scatter name="Data Points" data={data} fill={color} />
        </RechartsScatterChart>
      </ResponsiveContainer>
    </div>
  )
}

export default ScatterChart
