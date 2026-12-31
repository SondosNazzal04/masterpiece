import { ThemeToggle } from './ThemePicker'
import { avatarStyle } from './avatar'

export default function SidebarAccount({ user, initials, role, onSignOut, signingOut, settingsHref, loading = false }) {
  return <div className="rail-account">
    {user ? <a className="rail-control account-link" href={settingsHref} aria-label={user.name + ', account settings'} title={user.name + ', account settings'}>
      <span className="rail-avatar" style={avatarStyle(user.id)} aria-hidden="true">{initials}</span>
      <span className="sidebar-page-label account-copy" aria-hidden="true"><span className="account-name">{user.name}</span>{role && <span className="account-role">{role}</span>}</span>
    </a> : loading && <div className="rail-control account-link account-loading" role="status" aria-label="Loading account">
      <span className="rail-avatar" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3" /><path d="M5 20v-2a7 7 0 0 1 14 0v2" /></svg></span>
      <span className="sidebar-page-label account-copy">Loading account</span>
    </div>}
    <ThemeToggle compact />
    <button className="rail-control" type="button" aria-label="Sign out" title="Sign out" disabled={signingOut} onClick={onSignOut}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5" /></svg>
      <span className="sidebar-page-label" aria-hidden="true">Sign out</span>
    </button>
  </div>
}
