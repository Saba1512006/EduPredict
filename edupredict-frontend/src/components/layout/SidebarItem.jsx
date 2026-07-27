import React from 'react'

export function SidebarItem({ icon, label, active = false, onClick, collapsed = false, danger = false }) {
  return (
    <button
      type="button"
      className={`authenticated-sidebar-item${active ? ' is-active' : ''}${danger ? ' is-danger' : ''}`}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? label : undefined}
      title={collapsed ? label : undefined}
    >
      <span className="authenticated-sidebar-item-icon" aria-hidden="true">{icon}</span>
      <span className="authenticated-sidebar-item-label">{label}</span>
    </button>
  )
}

export default SidebarItem
