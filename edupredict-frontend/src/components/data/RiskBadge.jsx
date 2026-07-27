import React from 'react'
import Badge from '../ui/Badge'

export function RiskBadge({ probability, level }) {
  if (level) {
    const lvlLower = String(level).toLowerCase()
    if (lvlLower.includes('high')) return <Badge variant="danger">High Risk</Badge>
    if (lvlLower.includes('med')) return <Badge variant="warning">Medium Risk</Badge>
    return <Badge variant="success">Low Risk</Badge>
  }

  const prob = parseFloat(probability)
  if (isNaN(prob)) return <Badge variant="info">N/A</Badge>

  // If the percentage represents "Success/Clear" probability (higher is better):
  // Let's adjust or match the dropout index:
  // If it's a raw Dropout Risk Probability:
  if (prob >= 70) return <Badge variant="danger">High Risk ({prob.toFixed(0)}%)</Badge>
  if (prob >= 40) return <Badge variant="warning">Medium Risk ({prob.toFixed(0)}%)</Badge>
  return <Badge variant="success">Low Risk ({prob.toFixed(0)}%)</Badge>
}

export default RiskBadge
