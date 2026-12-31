import PageSkeleton from '../../../PageSkeleton'
import ThemePicker from '../../../ThemePicker'
import { avatarStyle } from '../../../avatar'
import { useEffect, useState } from 'react'
import './settings.css'

function useSettingsAction() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function perform(action, success) {
    setPending(true)
    setError('')
    setNotice('')
    try {
      await action()
      setNotice(success)
      return true
    } catch (failure) {
      setError(failure.message)
      return false
    } finally {
      setPending(false)
    }
  }

  return { pending, error, notice, perform }
}

function Feedback({ error, notice }) {
  return (
    <>
      {error && <p className="settings-feedback" role="alert">{error}</p>}
      {notice && <p className="settings-feedback" role="status">{notice}</p>}
    </>
  )
}

function Profile({ user, request, onUpdate }) {
  const action = useSettingsAction()
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase()

  function save(event) {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget))
    action.perform(async () => {
      const data = await request('/user/profile', { method: 'PATCH', body })
      onUpdate(data.user)
    }, 'Profile saved.')
  }

  return (
    <section className="settings-card" id="profile" aria-labelledby="profile-title">
      <h2 id="profile-title">Profile</h2>
      <div className="settings-profile">
        <span className="settings-avatar" style={avatarStyle(user.id)} aria-hidden="true">{initials}</span>
        <div><strong>{user.name}</strong><p>{user.email}</p></div>
      </div>
      <form onSubmit={save}>
        <div className="settings-fields">
          <label>Display name<input name="name" autoComplete="name" defaultValue={user.name} required maxLength={100} /></label>
          <label>Username<input name="username" autoComplete="username" defaultValue={user.username} required maxLength={40} /></label>
        </div>
        <button disabled={action.pending}>{action.pending ? 'Saving…' : 'Save profile'}</button>
      </form>
      <Feedback {...action} />
    </section>
  )
}

function Teammates({ connections, request, onChange }) {
  const action = useSettingsAction()

  async function add(event) {
    event.preventDefault()
    const form = event.currentTarget
    const body = Object.fromEntries(new FormData(form))
    const saved = await action.perform(async () => {
      const { connection } = await request('/user/connections', { method: 'POST', body })
      onChange((people) => [...people.filter((item) => item.id !== connection.id), connection]
        .sort((first, second) => first.name.localeCompare(second.name)))
    }, 'Teammate saved.')
    if (saved) form.reset()
  }

  function remove(connection) {
    action.perform(async () => {
      await request('/user/connections/' + connection.id, { method: 'DELETE' })
      onChange((people) => people.filter((item) => item.id !== connection.id))
    }, 'Teammate removed.')
  }

  return (
    <section className="settings-card" id="teammates" aria-labelledby="teammates-title">
      <h2 id="teammates-title">Saved teammates</h2>
      <p className="settings-caption">Keep a private list of people you invite to projects.</p>
      <form onSubmit={add} className="settings-inline">
        <label>Email or username<input name="identifier" required maxLength={255} /></label>
        <button disabled={action.pending}>Save teammate</button>
      </form>
      {connections.length === 0 ? <p className="settings-empty">No saved teammates yet.</p> : (
        <ul className="settings-list">
          {connections.map((person) => (
            <li key={person.id}>
              <div><strong>{person.name}</strong><p>@{person.username}</p></div>
              <button type="button" className="suggestion-secondary" disabled={action.pending}
                aria-label={'Remove teammate ' + person.name} onClick={() => remove(person)}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <Feedback {...action} />
    </section>
  )
}

function GitHubTokens({ request, github, tokenData, onChange, onGitHubUpdate, project }) {
  const action = useSettingsAction()
  const [adding, setAdding] = useState(tokenData.tokens.length === 0 && !tokenData.legacy_token_saved)
  const [confirming, setConfirming] = useState(null)
  const [projectId, setProjectId] = useState(() => tokenData.repositories.some((repo) => repo.id === project?.id)
    ? String(project.id) : '')
  const tokens = tokenData.legacy_token_saved
    ? [...tokenData.tokens, { id: 'legacy', label: 'Previously saved token', scope: 'Account fallback' }]
    : tokenData.tokens

  async function add(event) {
    event.preventDefault()
    const form = event.currentTarget
    const body = Object.fromEntries(new FormData(form))
    const saved = await action.perform(async () => {
      const data = await request('/user/github-tokens', { method: 'POST', body })
      onChange((previous) => ({ ...previous, tokens: [data.token, ...previous.tokens] }))
      onGitHubUpdate(data.github)
    }, 'GitHub token saved.')
    if (saved) {
      form.reset()
      setAdding(false)
    }
  }

  async function remove(token) {
    const removed = await action.perform(async () => {
      const legacy = token.id === 'legacy'
      const data = legacy
        ? await request('/user/github-issues', { method: 'PATCH', body: { action: 'remove' } })
        : await request('/user/github-tokens/' + token.id, { method: 'DELETE' })
      onChange((previous) => legacy
        ? { ...previous, legacy_token_saved: false }
        : { ...previous, tokens: previous.tokens.filter((item) => item.id !== token.id) })
      onGitHubUpdate(data.github)
    }, 'GitHub token removed from TeamFlow.')
    if (removed) setConfirming(null)
  }

  return (
    <section className="settings-card" id="github-issues" aria-labelledby="github-settings-title">
      <header className="settings-card-header">
        <div>
          <h2 id="github-settings-title">GitHub Issues</h2>
          <p className="settings-caption">Use a fine-grained token with <strong>Issues: Read and write</strong> for the repositories it covers.
            {' '}<a href="https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#creating-a-fine-grained-personal-access-token"
              target="_blank" rel="noreferrer">Token guide</a></p>
        </div>
        {!adding && <button type="button" onClick={() => setAdding(true)}>Add token</button>}
      </header>
      {github.server_configured && <p className="settings-caption">A server token is also configured for this account.</p>}
      {tokens.length === 0 ? <p className="settings-empty">No GitHub tokens saved.</p> : (
        <ul className="settings-list">
          {tokens.map((token) => (
            <li key={token.id}>
              <div><strong>{token.label}</strong><p>{token.scope}</p></div>
              {confirming === token.id ? (
                <div className="github-actions">
                  <button type="button" className="settings-danger" disabled={action.pending}
                    onClick={() => remove(token)}>Confirm removal</button>
                  <button type="button" className="suggestion-secondary" disabled={action.pending}
                    onClick={() => setConfirming(null)}>Cancel</button>
                </div>
              ) : (
                <button type="button" className="suggestion-secondary" disabled={action.pending}
                  aria-label={'Remove token ' + token.label} onClick={() => setConfirming(token.id)}>Remove token</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <form className="settings-token-form" onSubmit={add} autoComplete="off">
          <div className="settings-fields">
            <label>Token name<input name="label" required maxLength={80} placeholder="e.g. Portfolio repo" /></label>
            <label>Use for
              <select name="project_id" value={projectId} onChange={(event) => setProjectId(event.target.value)}>
                <option value="">A GitHub account or organization</option>
                {tokenData.repositories.map((repo) => (
                  <option key={repo.id} value={repo.id}>{repo.repository}</option>
                ))}
              </select>
            </label>
            {!projectId && (
              <label>GitHub owner
                <input name="github_owner" required maxLength={39} placeholder="GitHub username or organization" />
              </label>
            )}
            <label>GitHub token
              <input type="password" name="github_token" autoComplete="new-password" required maxLength={255}
                pattern="github_pat_[A-Za-z0-9_]+" placeholder="github_pat_…" />
            </label>
          </div>
          <div className="github-actions">
            <button disabled={action.pending}>{action.pending ? 'Saving…' : 'Save GitHub token'}</button>
            <button type="button" className="suggestion-secondary" disabled={action.pending}
              onClick={() => setAdding(false)}>Cancel</button>
          </div>
        </form>
      )}
      <Feedback {...action} />
    </section>
  )
}

export default function AccountSettings({ user, github, request, onProfileUpdate, onGitHubUpdate, project }) {
  const [connections, setConnections] = useState(null)
  const [tokenData, setTokenData] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    Promise.all([request('/user/connections'), request('/user/github-tokens')]).then(
      ([team, tokens]) => {
        if (current) {
          setConnections(team.connections)
          setTokenData(tokens)
        }
      },
      (failure) => { if (current) setError(failure.message) },
    )
    return () => { current = false }
  }, [request, attempt])

  if (!tokenData && !error) return <PageSkeleton page="Settings" label="Loading account settings" />

  return (
    <div className="account-settings">
      <header className="settings-header">
        <div><h1>Settings</h1><p>Manage your account, teammates, and GitHub access.</p></div>
        {project && <a href={'/board?project=' + project.id}>Back to Board</a>}
      </header>
      <div className="settings-layout">
        <nav className="settings-navigation" aria-label="Settings sections">
          <a href="#profile">Profile</a>
          <a href="#appearance">Appearance</a>
          <a href="#teammates">Saved teammates</a>
          <a href="#github-issues">GitHub Issues</a>
        </nav>
        <div className="settings-sections">
          <Profile user={user} request={request} onUpdate={onProfileUpdate} />
          <section id="appearance" className="settings-card"><h2>Appearance</h2><label>Color theme<ThemePicker /></label></section>
          {connections && <Teammates connections={connections} request={request} onChange={setConnections} />}
          {tokenData && <GitHubTokens tokenData={tokenData} request={request} github={github}
            onChange={setTokenData} onGitHubUpdate={onGitHubUpdate} project={project} />}
          {error && (
            <div className="settings-card">
              <p role="alert">{error}</p>
              <button onClick={() => { setError(''); setAttempt(attempt + 1) }}>Retry settings</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
