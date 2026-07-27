export const ROLE_ALIASES = Object.freeze({
  admin: 'admin',
  super_admin: 'admin',
  teacher: 'teacher',
  faculty_teacher: 'teacher',
  student: 'student',
  analyst: 'analyst',
  analyst_agent: 'analyst'
})

export const ROLE_DASHBOARDS = Object.freeze({
  admin: '/admin',
  teacher: '/teacher',
  student: '/student',
  analyst: '/analyst'
})

export const NAVIGATION_BY_ROLE = Object.freeze({
  admin: [
    {
      label: 'Overview',
      items: [
        { path: '/admin', label: 'Dashboard', icon: 'dashboard', exact: true }
      ]
    },
    {
      label: 'People',
      items: [
        { path: '/admin/users', label: 'Users', icon: 'users', exact: true },
        { path: '/admin/departments', label: 'Departments', icon: 'departments' },
        { path: '/admin/subjects', label: 'Subjects', icon: 'subjects' },
        { path: '/admin/classes', label: 'Classes', icon: 'classes' },
        { path: '/admin/support', label: 'Support Inbox', icon: 'support' }
      ]
    },
    {
      label: 'Data pipeline',
      items: [
        { path: '/admin/datasets', label: 'Data Ingestion', icon: 'database' },
        { path: '/admin/storage', label: 'Storage', icon: 'storage' },
        { path: '/admin/mapreduce', label: 'MapReduce', icon: 'activity' },
        { path: '/admin/training', label: 'Model Training', icon: 'brain' }
      ]
    },
    {
      label: 'Decision support',
      items: [
        { path: '/admin/predictions', label: 'Predictions & Risk Alerts', icon: 'prediction' }
      ]
    },
    {
      label: 'Insights & analytics',
      items: [
        { path: '/admin/anomalies', label: 'Anomaly Detection', icon: 'anomaly' },
        { path: '/admin/statistics', label: 'Statistical Analysis', icon: 'statistics' },
        { path: '/admin/explore', label: 'Data Exploration', icon: 'explore' },
        { path: '/admin/population', label: 'Population & Retention', icon: 'population' }
      ]
    },
    {
      label: 'Governance',
      items: [
        { path: '/admin/audit', label: 'Audit Logs', icon: 'audit' }
      ]
    }
  ],
  analyst: [
    {
      label: 'Overview',
      items: [
        { path: '/analyst', label: 'Dashboard', icon: 'dashboard', exact: true }
      ]
    },
    {
      label: 'Analytics workflow',
      items: [
        { path: '/analyst/datasets', label: 'Data Ingestion', icon: 'database' },
        { path: '/analyst/storage', label: 'Storage', icon: 'storage' },
        { path: '/analyst/mapreduce', label: 'MapReduce', icon: 'activity' },
        { path: '/analyst/training', label: 'Model Training', icon: 'brain' },
        { path: '/analyst/predictions', label: 'Batch Predictions', icon: 'prediction' }
      ]
    },
    {
      label: 'Insights & analytics',
      items: [
        { path: '/analyst/anomalies', label: 'Anomaly Detection', icon: 'anomaly' },
        { path: '/analyst/statistics', label: 'Statistical Analysis', icon: 'statistics' },
        { path: '/analyst/explore', label: 'Data Exploration', icon: 'explore' },
        { path: '/analyst/population', label: 'Population & Retention', icon: 'population' }
      ]
    },
    {
      label: 'Governance',
      items: [
        { path: '/analyst/audit', label: 'Audit Logs', icon: 'audit' }
      ]
    }
  ],
  teacher: [
    {
      label: 'Overview',
      items: [
        { path: '/teacher', label: 'Dashboard', icon: 'dashboard', exact: true }
      ]
    },
    {
      label: 'Student support',
      items: [
        { path: '/teacher/classes', label: 'My Students', icon: 'users' },
        { path: '/teacher/attendance', label: 'Attendance', icon: 'attendance' },
        { path: '/teacher/gradebook', label: 'Student Performance', icon: 'performance' },
        { path: '/teacher/insights', label: 'Predictions & Risk Alerts', icon: 'prediction' }
      ]
    },
    {
      label: 'Governance',
      items: [
        { path: '/teacher/audit', label: 'My Audit Activity', icon: 'audit' }
      ]
    }
  ],
  student: [
    {
      label: 'Overview',
      items: [
        { path: '/student', label: 'Dashboard', icon: 'dashboard', exact: true }
      ]
    },
    {
      label: 'My records',
      items: [
        { path: '/student/profile', label: 'My Academic Record', icon: 'student' },
        { path: '/student/attendance', label: 'My Attendance', icon: 'attendance' },
        { path: '/student/insights', label: 'My Risk & Prediction', icon: 'prediction' },
        { path: '/student/notifications', label: 'Notifications', icon: 'notifications' },
        { path: '/student/support', label: 'Support & Feedback', icon: 'support' }
      ]
    }
  ]
})

export const ACTIVE_ROUTE_PATHS = Object.freeze(
  Object.values(NAVIGATION_BY_ROLE)
    .flatMap((sections) => sections.flatMap((section) => section.items.map((item) => item.path)))
)

export const LEGACY_REDIRECTS = Object.freeze({
  '/admin/dashboard': '/admin',
  '/admin/hadoop': '/admin/storage',
  '/admin/model': '/admin/training',
  '/admin/ml-models': '/admin/training',
  '/admin/reports': '/admin',
  '/admin/alerts': '/admin/predictions',
  '/admin/exams': '/admin',
  '/admin/fees': '/admin',
  '/admin/calendar': '/admin',
  '/admin/monitor': '/admin',
  '/admin/monitoring': '/admin',
  '/admin/security': '/admin',
  '/admin/settings': '/admin',
  '/teacher/dashboard': '/teacher',
  '/teacher/ml-insights': '/teacher/insights',
  '/teacher/messages': '/teacher',
  '/teacher/assignments': '/teacher',
  '/teacher/reports': '/teacher',
  '/teacher/communication': '/teacher',
  '/teacher/schedule': '/teacher',
  '/teacher/materials': '/teacher',
  '/teacher/leave': '/teacher',
  '/teacher/leave-review': '/teacher',
  '/teacher/evaluations': '/teacher',
  '/teacher/evaluation': '/teacher',
  '/teacher/settings': '/teacher',
  '/student/dashboard': '/student',
  '/student/courses': '/student/profile',
  '/student/grades': '/student/profile',
  '/student/assignments': '/student',
  '/student/schedule': '/student',
  '/student/documents': '/student/support',
  '/student/settings': '/student',
  '/analyst/dashboard': '/analyst',
  '/analyst/studio': '/analyst/explore',
  '/analyst/models': '/analyst/training',
  '/analyst/ml-center': '/analyst/training',
  '/analyst/workspace': '/analyst/predictions',
  '/analyst/hdfs': '/analyst/storage',
  '/analyst/pipeline': '/analyst',
  '/analyst/reports': '/analyst',
  '/analyst/toolkit': '/analyst/statistics',
  '/analyst/stats': '/analyst/statistics',
  '/analyst/insights': '/analyst',
  '/analyst/export': '/analyst/predictions'
})

export function normalizeRole(role) {
  return ROLE_ALIASES[role] || null
}

export function dashboardPathForRole(role) {
  return ROLE_DASHBOARDS[normalizeRole(role)] || '/'
}

export function navigationForRole(role) {
  return NAVIGATION_BY_ROLE[normalizeRole(role)] || []
}

export function isSafeRoleDestination(role, path) {
  const normalizedRole = normalizeRole(role)
  if (!normalizedRole || typeof path !== 'string' || !path.startsWith('/')) return false
  return path === ROLE_DASHBOARDS[normalizedRole] || path.startsWith(`${ROLE_DASHBOARDS[normalizedRole]}/`)
}

export function profilePathForRole(role) {
  const normalizedRole = normalizeRole(role)
  return {
    admin: '/admin/profile',
    teacher: '/teacher/profile',
    student: '/student/account',
    analyst: '/analyst/profile'
  }[normalizedRole] || '/'
}
export function notificationPathForRole(role) {
  const normalizedRole = normalizeRole(role)
  return {
    admin: '/admin/predictions',
    analyst: '/analyst/predictions',
    teacher: '/teacher/insights',
    student: '/student/notifications'
  }[normalizedRole] || '/'
}

export function isNavigationItemActive(item, pathname) {
  return item.exact ? pathname === item.path : pathname === item.path || pathname.startsWith(`${item.path}/`)
}

export function navigationLabelForPath(role, pathname) {
  if (pathname === profilePathForRole(role)) return 'My Profile'
  const items = navigationForRole(role).flatMap((section) => section.items)
  const match = items
    .filter((item) => pathname === item.path || pathname.startsWith(`${item.path}/`))
    .sort((left, right) => right.path.length - left.path.length)[0]
  if (match) return match.label
  if (/^\/teacher\/classes\/[^/]+\/roster$/.test(pathname)) return 'Student Roster'
  return 'Page'
}
