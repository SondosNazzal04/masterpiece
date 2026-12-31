import SidebarAccount from '../../SidebarAccount'
import PageIcon from '../../PageIcon'
import DesktopSidebar from '../../DesktopSidebar'
import { avatarStyle } from '../../avatar'
import { ThemeToggle } from '../../ThemePicker'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { adminFeatures } from './admin-features'

const sections = [
  { label: 'Platform', pages: [
    ['/', 'Overview'],
    ['/users', 'Users'],
    ['/projects', 'Projects'],
    ['/tasks', 'Tasks'],
    ['/reports', 'Project health'],
    ...(adminFeatures.productInsights ? [['/adoption', 'Product insights']] : []),
  ] },
  ...(adminFeatures.subscriptions ? [{ label: 'Business', pages: [['/subscriptions', 'Subscriptions']] }] : []),
  ...(adminFeatures.moderation ? [{ label: 'Safety', pages: [['/moderation', 'Moderation']] }] : []),
]

export default function PlatformLayout({ user, signingOut, onSignOut, children }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { pathname } = useLocation()
  const menu = useRef(null)
  const sidebar = useRef(null)
  const currentPage = sections.flatMap((section) => section.pages)
    .find(([path]) => path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(path + '/'))?.[1]
    ?? (pathname === '/settings' ? 'Settings' : 'Administration')
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase()

  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 1024px)').matches)
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1024px)')
    function resize() {
      setCompact(media.matches)
      setMenuOpen(false)
    }
    media.addEventListener('change', resize)
    return () => media.removeEventListener('change', resize)
  }, [])

  function openMenu() {
    sidebar.current.showModal()
    setMenuOpen(true)
  }

  function closeMenu() {
    sidebar.current?.close()
  }

  const navigation = (
    <>
      <NavLink className="admin-brand" to="/" end onClick={closeMenu}>
        <span className="admin-brand-mark" aria-hidden="true" />
        <span><strong>TeamFlow</strong><small>Platform admin</small></span>
      </NavLink>
      <nav aria-label="Platform administration">
        {sections.map(({ label, pages }) => <div className="nav-section" key={label}>
          <p>{label}</p>
          {pages.map(([path, name]) => <NavLink aria-label={name} key={path} to={path} end={path === '/'} onClick={closeMenu}>
            <PageIcon page={name} /><span className="sidebar-page-label">{name}</span>
          </NavLink>)}
        </div>)}
      </nav>
    </>
  )

  return <div className="admin-shell">
    <a className="skip-link" href="#platform-content" onClick={(event) => {
      event.preventDefault()
      document.getElementById('platform-content')?.focus()
    }}>Skip to content</a>
    {compact ? (
      <dialog ref={sidebar} className="admin-sidebar admin-drawer" id="admin-sidebar" aria-label="Admin navigation"
        onClose={() => { setMenuOpen(false); menu.current?.focus({ preventScroll: true }) }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return
          const bounds = event.currentTarget.getBoundingClientRect()
          if (event.clientX >= bounds.right || event.clientX < bounds.left) closeMenu()
        }}>
        <button type="button" className="admin-drawer-close" aria-label="Close menu" onClick={closeMenu}>×</button>
        {navigation}
      </dialog>
    ) : <DesktopSidebar id="admin-sidebar" className="admin-sidebar"
        account={<SidebarAccount settingsHref="#/settings" user={user} initials={initials} onSignOut={onSignOut} signingOut={signingOut} />}>{navigation}</DesktopSidebar>}
    <div className="admin-main">
      <header className="admin-topbar">
        <button ref={menu} className="menu-toggle" aria-expanded={menuOpen} aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-controls="admin-sidebar"
          onClick={openMenu}><span className="navigation-icon" aria-hidden="true" /></button>
        <p className="admin-context">Admin <span aria-hidden="true">/</span> <strong>{currentPage}</strong></p>
        <div className="account">
          <ThemeToggle />
          <NavLink to="/settings" className="admin-account account-link" aria-label={user.name + ', account settings'}><span className="admin-avatar" style={avatarStyle(user.id)} aria-hidden="true">{initials}</span><span className="admin-account-name">{user.name}</span></NavLink>
          <button onClick={onSignOut} disabled={signingOut}>{signingOut ? 'Signing out…' : 'Sign out'}</button>
        </div>
      </header>
      <main className="page platform-page" id="platform-content" tabIndex={-1}>{children}</main>
    </div>
  </div>
}
