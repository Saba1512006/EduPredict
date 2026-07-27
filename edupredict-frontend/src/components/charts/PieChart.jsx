import React from 'react'
import {
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts'

const DEFAULT_COLORS = ['#1D9E75', '#378ADD', '#7F77DD', '#BA7517', '#D85A30', '#64748b']

export function PieChart({ data = [], nameKey = 'name', valueKey = 'value', height = 260, colors = DEFAULT_COLORS }) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <RechartsPieChart>
          <Tooltip
            contentStyle={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--ctrl-radius)',
              fontSize: '12px',
              boxShadow: 'var(--shadow-md)'
            }}
          />
          <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
          <Pie
            data={data}
            dataKey={valueKey}
            nameKey={nameKey}
            cx="50%"
            cy="50%"
            outerRadius={70}
            fill="var(--primary)"
            label={({ name, percent }) => `${(percent * 100).toFixed(0)}%`}
            labelLine={false}
            style={{ outline: 'none' }}
          >
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
            ))}
          </Pie>
        </RechartsPieChart>
      </ResponsiveContainer>
    </div>
  )
}

export default PieChart
