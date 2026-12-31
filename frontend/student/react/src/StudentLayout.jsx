import { SidebarSkeleton } from '../../../PageSkeleton'
import SidebarAccount from '../../../SidebarAccount'
import PageIcon from '../../../PageIcon'
import DesktopSidebar from '../../../DesktopSidebar'
import { useEffect, useRef, useState } from 'react'
import './student-layout.css'

const navigation = [
  { label: 'Workspace', pages: ['Overview', 'Board', 'Projects', 'Project health', 'Skills Profile'] },
]

const routes = { Overview: '/overview', Board: '/board', Projects: '/projects', 'Project health': '/project-health', 'Skills Profile': '/skills' }

export default function StudentLayout({ user, project, page: activePage, onSignOut, onNavigate, loading = false, children }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef(null)
  const initials = user?.name.trim().split(/\s+/).slice(0, 2)
    .map((part) => part[0]).join('').toUpperCase()
  const role = project && user && (project.created_by === user.id ? 'Team lead' : 'Team member')

  const settingsHref = '/settings' + (project ? '?project=' + project.id : '')
  const drawer = useRef(null)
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

  function openDrawer() {
    drawer.current.showModal()
    setMenuOpen(true)
  }

  function handleNavigation(event) {
    if (!onNavigate || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    const anchor = event.target.closest('a[href]')
    if (!anchor || anchor.hasAttribute('download') || (anchor.target && anchor.target !== '_self')) return
    const url = new URL(anchor.href, window.location.origin)
    if (url.origin !== window.location.origin || ![...Object.values(routes), '/settings'].includes(url.pathname)) return
    if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) return
    event.preventDefault()
    if (drawer.current?.open) drawer.current.close()
    onNavigate(url)
  }

  const sidebarContent = loading ? <SidebarSkeleton /> : (
    <>
        <a href="/overview" className="student-sidebar-brand">
          <span className="student-brand-mark" aria-hidden="true" />
          TeamFlow
        </a>
        <nav className="student-sidebar-nav" aria-label="Student workspace">
          {navigation.map(({ label, pages }) => (
            <div key={label}>
              <p className="student-nav-label">{label}</p>
              <ul className="student-nav-group" aria-label={label}>
                {pages.map((page) => (
                  <li key={page}>
                    <a className="student-nav-link" href={routes[page] + (project && page !== 'Board' ? '?project=' + project.id : '')}
                      aria-current={page === activePage ? 'page' : undefined} aria-label={page} title={page}>
                      <PageIcon page={page} /><span className="sidebar-page-label">{page}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <SidebarAccount settingsHref={settingsHref} user={user} initials={initials} role={role}
          onSignOut={onSignOut} loading={!user} />
    </>
  )

  return (
    <div className="student-layout" onClick={handleNavigation}>
      <div className="student-mobile-bar">
        <button ref={menuButton} type="button" className="student-menu-button"
          aria-label="Open menu" aria-controls="student-sidebar" aria-expanded={menuOpen} onClick={openDrawer}>
          <span className="navigation-icon" aria-hidden="true" />
        </button>
        <span>TeamFlow</span>
      </div>
      {compact ? (
        <dialog ref={drawer} id="student-sidebar" aria-label="Student navigation" className="student-sidebar student-drawer"
          onClose={() => { setMenuOpen(false); menuButton.current?.focus({ preventScroll: true }) }}
          onClick={(event) => {
            if (event.target !== event.currentTarget) return
            const bounds = event.currentTarget.getBoundingClientRect()
            if (event.clientX >= bounds.right || event.clientX < bounds.left) event.currentTarget.close()
          }}>
          <button type="button" className="drawer-close" aria-label="Close menu"
            onClick={() => drawer.current.close()}>×</button>
          {sidebarContent}
        </dialog>
      ) : <DesktopSidebar id="student-sidebar" className="student-sidebar">{sidebarContent}</DesktopSidebar>}
      <div className="student-content">{children}</div>
    </div>
  )
}
