import { useLayoutEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { adminFeatures } from './admin-features'

const sections = [
  { label: 'Platform', pages: [
    ['/', 'Overview', '▦'],
    ['/users', 'Users', '◎'],
    ['/projects', 'Projects', '▤'],
    ['/tasks', 'Tasks', '✓'],
    ['/reports', 'Project health', '↗'],
    ...(adminFeatures.productInsights ? [['/adoption', 'Product insights', '▥']] : []),
  ] },
  ...(adminFeatures.subscriptions ? [{ label: 'Business', pages: [['/subscriptions', 'Subscriptions', '◇']] }] : []),
  ...(adminFeatures.moderation ? [{ label: 'Safety', pages: [['/moderation', 'Moderation', '⚑']] }] : []),
]

export default function PlatformLayout({ user, signingOut, onSignOut, children }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { pathname } = useLocation()
  const menu = useRef(null)
  const sidebar = useRef(null)
  const currentPage = sections.flatMap((section) => section.pages)
    .find(([path]) => path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(path + '/'))?.[1]
    ?? 'Administration'
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase()

  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  function toggleMenu() {
    setMenuOpen(!menuOpen)
    if (!menuOpen) requestAnimationFrame(() => sidebar.current?.querySelector('a')?.focus())
  }

  function closeOnEscape(event) {
    if (event.key === 'Escape' && menuOpen) {
      setMenuOpen(false)
      menu.current?.focus()
    }
  }

  return <div className="admin-shell" onKeyDown={closeOnEscape}>
    <a className="skip-link" href="#platform-content" onClick={(event) => {
      event.preventDefault()
      document.getElementById('platform-content')?.focus()
    }}>Skip to content</a>
    <aside ref={sidebar} className={`admin-sidebar${menuOpen ? ' admin-sidebar-open' : ''}`} id="admin-sidebar">
      <NavLink className="admin-brand" to="/" end onClick={() => setMenuOpen(false)}>
        <span className="admin-brand-mark" aria-hidden="true" />
        <span><strong>TeamFlow</strong><small>Platform admin</small></span>
      </NavLink>
      <nav aria-label="Platform administration">
        {sections.map(({ label, pages }) => <div className="nav-section" key={label}>
          <p>{label}</p>
          {pages.map(([path, name, icon]) => <NavLink key={path} to={path} end={path === '/'} onClick={() => setMenuOpen(false)}>
            <span aria-hidden="true">{icon}</span>{name}
          </NavLink>)}
        </div>)}
      </nav>
    </aside>
    <div className="admin-main">
      <header className="admin-topbar">
        <button ref={menu} className="menu-toggle" aria-expanded={menuOpen} aria-controls="admin-sidebar"
          onClick={toggleMenu}>{menuOpen ? 'Close menu' : 'Menu'}</button>
        <p className="admin-context">Admin <span aria-hidden="true">/</span> <strong>{currentPage}</strong></p>
        <div className="account">
          <span className="admin-account"><span className="admin-avatar" aria-hidden="true">{initials}</span>{user.name}</span>
          <button onClick={onSignOut} disabled={signingOut}>{signingOut ? 'Signing out…' : 'Sign out'}</button>
        </div>
      </header>
      <main className="page platform-page" id="platform-content" tabIndex={-1}>{children}</main>
    </div>
  </div>
}
