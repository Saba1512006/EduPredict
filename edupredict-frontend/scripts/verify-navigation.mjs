import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import {
  ACTIVE_ROUTE_PATHS,
  LEGACY_REDIRECTS,
  NAVIGATION_BY_ROLE,
  dashboardPathForRole,
  isSafeRoleDestination,
  normalizeRole
} from '../src/navigation/navigationConfig.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const [appSource, sidebarSource, landingSource, protectedSource, layoutCss] = await Promise.all([
  readFile(path.join(root, 'src/App.jsx'), 'utf8'),
  readFile(path.join(root, 'src/components/layout/Sidebar.jsx'), 'utf8'),
  readFile(path.join(root, 'src/pages/public/LandingPage.jsx'), 'utf8'),
  readFile(path.join(root, 'src/components/layout/ProtectedRoute.jsx'), 'utf8'),
  readFile(path.join(root, 'src/components/layout/AuthenticatedLayout.css'), 'utf8')
])

assert.equal(normalizeRole('super_admin'), 'admin')
assert.equal(normalizeRole('faculty_teacher'), 'teacher')
assert.equal(normalizeRole('analyst_agent'), 'analyst')
assert.equal(dashboardPathForRole('super_admin'), '/admin')
assert.equal(dashboardPathForRole('faculty_teacher'), '/teacher')
assert.equal(dashboardPathForRole('student'), '/student')
assert.equal(dashboardPathForRole('analyst_agent'), '/analyst')

for (const [role, sections] of Object.entries(NAVIGATION_BY_ROLE)) {
  const items = sections.flatMap((section) => section.items)
  const paths = items.map((item) => item.path)
  assert.equal(new Set(paths).size, paths.length, `${role} navigation contains a duplicate route`)
  assert.ok(paths.includes(dashboardPathForRole(role)), `${role} dashboard is missing`)
  for (const item of items) {
    assert.ok(item.label.trim(), `${role} has an empty navigation label`)
    assert.ok(item.path === `/${role}` || item.path.startsWith(`/${role}/`), `${item.path} crosses role boundaries`)
    assert.ok(appSource.includes(`path="${item.path}"`), `${item.path} is not registered in App.jsx`)
    assert.ok(!Object.hasOwn(LEGACY_REDIRECTS, item.path), `${item.path} is both active and legacy`)
  }
}

assert.equal(new Set(ACTIVE_ROUTE_PATHS).size, ACTIVE_ROUTE_PATHS.length, 'Active route paths are duplicated')
assert.equal(isSafeRoleDestination('student', '/student/attendance'), true)
assert.equal(isSafeRoleDestination('student', '/admin'), false)
assert.equal(isSafeRoleDestination('analyst', '//evil.example'), false)
assert.ok(sidebarSource.includes('Public Website'), 'Authenticated sidebar lacks the public website action')
assert.ok(sidebarSource.includes("goTo('/')"), 'Public website action does not use client-side navigation')
assert.ok(landingSource.includes('useVerifiedSession'), 'Landing page does not backend-verify a saved session')
assert.ok(landingSource.includes('Return to Dashboard'), 'Landing page lacks the dashboard return action')
assert.ok(protectedSource.includes('state={{ from: location.pathname }}'), 'Protected route does not preserve the intended route')
assert.ok(appSource.includes('<NotFoundPage />'), 'Unknown-route page is not registered')
assert.ok(appSource.includes('<AccessDeniedPage />'), 'Access-denied page is not registered')
assert.ok(layoutCss.includes('@media (max-width: 899px)'), 'Mobile drawer breakpoint is missing')
assert.ok(layoutCss.includes('.authenticated-sidebar.is-open'), 'Mobile drawer open state is missing')

console.log(`Navigation contract passed: ${Object.keys(NAVIGATION_BY_ROLE).length} roles, ${ACTIVE_ROUTE_PATHS.length} visible routes, ${Object.keys(LEGACY_REDIRECTS).length} safe legacy redirects.`)
