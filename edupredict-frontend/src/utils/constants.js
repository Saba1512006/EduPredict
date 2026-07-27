export const RISK_LEVELS = {
  LOW: { label: 'Low Risk', color: 'var(--status-low)', bg: 'var(--primary-light)' },
  MEDIUM: { label: 'Medium Risk', color: 'var(--status-medium)', bg: 'rgba(186, 117, 23, 0.15)' },
  HIGH: { label: 'High Risk', color: 'var(--status-high)', bg: 'rgba(216, 90, 48, 0.15)' }
}

export const STATUS_COLORS = {
  Active: { color: 'var(--status-low)', bg: 'var(--primary-light)' },
  Inactive: { color: 'var(--text-muted)', bg: 'var(--bg-hover)' },
  Cleared: { color: 'var(--status-low)', bg: 'var(--primary-light)' },
  Failed: { color: 'var(--status-high)', bg: 'rgba(216, 90, 48, 0.15)' },
  Pending: { color: 'var(--status-medium)', bg: 'rgba(186, 117, 23, 0.15)' },
  Success: { color: 'var(--status-low)', bg: 'var(--primary-light)' },
  Error: { color: 'var(--status-high)', bg: 'rgba(216, 90, 48, 0.15)' }
}

export const ROLE_THEMES = {
  admin: { color: 'var(--role-admin)', title: 'System Administrator' },
  super_admin: { color: 'var(--role-admin)', title: 'Super Administrator' },
  teacher: { color: 'var(--role-teacher)', title: 'Faculty Instructor' },
  student: { color: 'var(--role-student)', title: 'Academic Student' },
  analyst: { color: 'var(--role-analyst)', title: 'Data Scientist / Analyst' },
  analyst_agent: { color: 'var(--role-analyst)', title: 'Data Scientist / Analyst' }
}

export const DEPARTMENTS = [
  'Software Engineering',
  'Computer Science',
  'Information Technology',
  'Data Science & AI',
  'Electrical Engineering'
]

export const EXAM_TYPES = [
  'Quiz 1',
  'Quiz 2',
  'Midterm',
  'Final Project',
  'Final Exam'
]
