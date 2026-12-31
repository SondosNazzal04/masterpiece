import { useState } from 'react'

export default function DesktopSidebar({ id, className, children, account }) {
  const key = 'teamflow.' + id + '.collapsed'
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(key) === 'true')
  const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar'

  function toggle() {
    localStorage.setItem(key, String(!collapsed))
    setCollapsed(!collapsed)
  }

  return <aside id={id} className={className} data-collapsed={collapsed}>
    <button type="button" className="sidebar-collapse" aria-label={label} title={label}
      aria-expanded={!collapsed} aria-controls={id + '-contents'} onClick={toggle}>
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor"
        strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2.5" y="4" width="19" height="16" rx="2.5" />
        <path d="M9 4v16" />
        <path d={collapsed ? 'm14 9 3 3-3 3' : 'm17 9-3 3 3 3'} />
      </svg>
    </button>
    <div id={id + '-contents'} className="desktop-sidebar-contents">{children}</div>
    {collapsed && account}
  </aside>
}
