import { useState } from 'react'
import { NavLink } from 'react-router-dom'

const sections = [
  { label: 'Platform', pages: [
    ['/', 'Overview', '▦'],
    ['/users', 'Users', '◎'],
    ['/projects', 'Projects', '▤'],
    ['/tasks', 'Tasks', '✓'],
    ['/reports', 'Project health', '↗'],
    ['/adoption', 'Product insights', '▥'],
  ] },
  { label: 'Business', pages: [['/subscriptions', 'Subscriptions', '◇']] },
  { label: 'Safety', pages: [['/moderation', 'Moderation', '⚑']] },
]

export default function PlatformLayout({ user, signingOut, onSignOut, children }) {
  const [menuOpen, setMenuOpen] = useState(false)

  return <div className="admin-shell">
    <a className="skip-link" href="#platform-content" onClick={(event) => {
      event.preventDefault()
      document.getElementById('platform-content')?.focus()
    }}>Skip to content</a>
    <aside className={`admin-sidebar${menuOpen ? ' admin-sidebar-open' : ''}`} id="admin-sidebar">
      <NavLink className="admin-brand" to="/" end onClick={() => setMenuOpen(false)}>
        <span className="admin-brand-mark" aria-hidden="true">✓</span>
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
        <button className="menu-toggle" aria-expanded={menuOpen} aria-controls="admin-sidebar" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? 'Close menu' : 'Menu'}</button>
        <p className="admin-context">TeamFlow <span>/</span> Administration</p>
        <div className="account"><span>{user.name}</span><button onClick={onSignOut} disabled={signingOut}>{signingOut ? 'Signing out…' : 'Sign out'}</button></div>
      </header>
      <main className="page platform-page" id="platform-content" tabIndex={-1}>{children}</main>
    </div>
  </div>
}
