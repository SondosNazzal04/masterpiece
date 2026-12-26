import { useRef, useState } from 'react'
import './student-layout.css'

const navigation = [
  { label: 'Project', pages: ['Overview', 'Projects', 'Board', 'Insights', 'Team'] },
  { label: 'Account', pages: ['Skill Profiles', 'Settings'] },
]

const routes = { Board: '/', Projects: '/projects' }

export default function StudentLayout({ user, project, page: activePage, onSignOut, children }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef(null)
  const initials = user?.name.trim().split(/\s+/).slice(0, 2)
    .map((part) => part[0]).join('').toUpperCase()
  const role = project && user && (project.created_by === user.id ? 'Team lead' : 'Team member')

  function closeOnEscape(event) {
    if (event.key === 'Escape' && menuOpen) {
      setMenuOpen(false)
      menuButton.current?.focus()
    }
  }

  return (
    <div className="student-layout" onKeyDown={closeOnEscape}>
      <div className="student-mobile-bar">
        <button ref={menuButton} type="button" className="student-menu-button"
          aria-controls="student-sidebar" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? 'Close menu' : 'Menu'}
        </button>
        <span>TeamFlow</span>
      </div>
      <aside id="student-sidebar" className="student-sidebar" data-open={menuOpen}>
        <div className="student-sidebar-brand">
          <span className="student-brand-mark" aria-hidden="true" />
          TeamFlow
        </div>
        <nav className="student-sidebar-nav" aria-label="Student workspace">
          {navigation.map(({ label, pages }) => (
            <div key={label}>
              <p className="student-nav-label">{label}</p>
              <ul className="student-nav-group" aria-label={label}>
                {pages.map((page) => (
                  <li key={page}>
                    {routes[page] ? (
                      <a className="student-nav-link" href={routes[page] + (project ? '?project=' + project.id : '')}
                        aria-current={page === activePage ? 'page' : undefined}>{page}</a>
                    ) : (
                      <span className="student-nav-link" aria-disabled="true">{page}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="student-sidebar-footer">
          {user && (
            <div className="student-sidebar-account">
              <span className="student-avatar" aria-hidden="true">{initials}</span>
              <div className="student-account-details">
                <p className="student-account-name">{user.name}</p>
                {role && <p className="student-account-role">{role}</p>}
              </div>
            </div>
          )}
          <button type="button" className="student-sign-out" onClick={onSignOut}>Sign out</button>
        </div>
      </aside>
      <div className="student-content">{children}</div>
    </div>
  )
}
