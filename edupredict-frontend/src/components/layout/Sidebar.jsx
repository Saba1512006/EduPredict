import React from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  IconActivity,
  IconAlertTriangle,
  IconBell,
  IconBook2,
  IconBuildingCommunity,
  IconBrain,
  IconChalkboard,
  IconChartArea,
  IconChartBar,
  IconChecklist,
  IconDatabase,
  IconHelpCircle,
  IconHistory,
  IconLayoutDashboard,
  IconMathFunction,
  IconMenu2,
  IconSearch,
  IconServer,
  IconUser,
  IconUsers,
  IconWorld,
  IconX
} from '@tabler/icons-react'
import {
  dashboardPathForRole,
  isNavigationItemActive,
  navigationForRole
} from '../../navigation/navigationConfig'
import SidebarItem from './SidebarItem'

const ICONS = {
  activity: IconActivity,
  anomaly: IconAlertTriangle,
  audit: IconHistory,
  attendance: IconChecklist,
  brain: IconBrain,
  classes: IconChalkboard,
  dashboard: IconLayoutDashboard,
  departments: IconBuildingCommunity,
  subjects: IconBook2,
  database: IconDatabase,
  explore: IconSearch,
  notifications: IconBell,
  population: IconChartArea,
  statistics: IconMathFunction,
  support: IconHelpCircle,
  performance: IconChartBar,
  prediction: IconChartBar,
  storage: IconServer,
  student: IconUser,
  users: IconUsers
}

export function Sidebar({ role, open, collapsed, onClose, onToggleCollapsed }) {
  const navigate = useNavigate()
  const location = useLocation()
  const sections = navigationForRole(role)
  const dashboardPath = dashboardPathForRole(role)

  const goTo = (path) => {
    navigate(path)
    onClose?.()
  }

  return (
    <aside className={`authenticated-sidebar${open ? ' is-open' : ''}${collapsed ? ' is-collapsed' : ''}`} aria-label="Role navigation">
      <div className="authenticated-sidebar-brand-row">
        <button
          type="button"
          className="authenticated-sidebar-brand"
          onClick={() => goTo(dashboardPath)}
          aria-label="Return to dashboard"
        >
          <img src="/logo.svg" alt="" />
          <span>EduPredict</span>
        </button>
        <button
          type="button"
          className="authenticated-sidebar-desktop-toggle"
          onClick={onToggleCollapsed}
          aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
          title={collapsed ? 'Expand navigation' : 'Collapse navigation'}
        >
          <IconMenu2 size={21} />
        </button>
        <button type="button" className="authenticated-sidebar-mobile-close" onClick={onClose} aria-label="Close navigation menu">
          <IconX size={20} />
        </button>
      </div>

      <nav className="authenticated-sidebar-navigation">
        {sections.map((section) => (
          <div className="authenticated-sidebar-section" key={section.label}>
            <span className="authenticated-sidebar-section-label">{section.label}</span>
            {section.items.map((item) => {
              const Icon = ICONS[item.icon] || IconLayoutDashboard
              return (
                <SidebarItem
                  key={item.path}
                  icon={<Icon size={20} />}
                  label={item.label}
                  active={isNavigationItemActive(item, location.pathname)}
                  onClick={() => goTo(item.path)}
                  collapsed={collapsed}
                />
              )
            })}
          </div>
        ))}
      </nav>

      <div className="authenticated-sidebar-footer">
        <SidebarItem
          icon={<IconWorld size={20} />}
          label="Public Website"
          onClick={() => goTo('/')}
          collapsed={collapsed}
        />
      </div>
    </aside>
  )
}

export default Sidebar
