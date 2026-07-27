import React from 'react'
import { useNavigate } from 'react-router-dom'
import {
  IconBell,
  IconChevronDown,
  IconLogout,
  IconMenu2,
  IconMoon,
  IconSun,
  IconUserCircle
} from '@tabler/icons-react'
import { useAuth } from '../../hooks/useAuth'
import { useNotificationStore } from '../../store/notificationStore'
import { useUiStore } from '../../store/uiStore'
import {
  normalizeRole,
  notificationPathForRole,
  profilePathForRole
} from '../../navigation/navigationConfig'
import Avatar from '../ui/Avatar'
import Dropdown from '../ui/Dropdown'
import Breadcrumb from './Breadcrumb'

const ROLE_LABELS = {
  admin: 'Administrator',
  analyst: 'Analyst',
  teacher: 'Teacher',
  student: 'Student'
}

export function TopHeader({ onOpenMenu }) {
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const { unreadCount } = useNotificationStore()
  const { theme, toggleTheme } = useUiStore()
  const roleLabel = ROLE_LABELS[normalizeRole(user?.role)] || 'User'

  const signOut = () => {
    void logout()
    navigate('/login', { replace: true })
  }

  const profileItems = [
    {
      label: 'My Profile',
      icon: <IconUserCircle size={16} />,
      onClick: () => navigate(profilePathForRole(user?.role))
    },
    {
      label: theme === 'light' ? 'Dark Mode' : 'Light Mode',
      icon: theme === 'light' ? <IconMoon size={16} /> : <IconSun size={16} />,
      onClick: toggleTheme
    },
    {
      label: 'Sign Out',
      icon: <IconLogout size={16} />,
      variant: 'danger',
      onClick: signOut
    }
  ]

  return (
    <header className="authenticated-top-header">
      <div className="authenticated-top-header-start">
        <button type="button" className="authenticated-mobile-menu-button" onClick={onOpenMenu} aria-label="Open navigation menu">
          <IconMenu2 size={22} />
        </button>
        <Breadcrumb />
      </div>

      <div className="authenticated-top-header-actions">
        <button
          type="button"
          className="authenticated-notification-button"
          onClick={() => navigate(notificationPathForRole(user?.role))}
          aria-label="Open notifications and risk alerts"
        >
          <IconBell size={20} />
          {unreadCount > 0 && <span>{unreadCount}</span>}
        </button>

        <div className="authenticated-user-summary">
          <Dropdown
            trigger={
              <button type="button" className="authenticated-user-menu-trigger" aria-label={`Open ${user?.name || 'user'} menu`}>
                <span className="authenticated-user-menu-copy">
                  <strong>{user?.name || 'User'}</strong>
                  <small>{roleLabel}</small>
                </span>
                <Avatar
                  name={user?.name || 'User'}
                  size="sm"
                  color={`var(--role-${normalizeRole(user?.role) || 'admin'})`}
                />
                <IconChevronDown size={16} className="authenticated-user-menu-chevron" />
              </button>
            }
            items={profileItems}
          />
        </div>
      </div>
    </header>
  )
}

export default TopHeader
