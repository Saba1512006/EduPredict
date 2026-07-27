import React from 'react'
import { LineChart, Line, ResponsiveContainer } from 'recharts'

export function MiniSparkline({ data = [], color = 'var(--primary)' }) {
  const chartData = data.map((val, idx) => ({ idx, val }))

  return (
    <div style={{ width: '60px', height: '20px', display: 'inline-block', verticalAlign: 'middle' }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData}>
          <Line 
            type="monotone" 
            dataKey="val" 
            stroke={color} 
            strokeWidth={1.5} 
            dot={false} 
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export default MiniSparkline
