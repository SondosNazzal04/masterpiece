import { useEffect, useState } from 'react'
import { clearSession, readSession, saveSession } from '../../../session'
import AccountSettings from './AccountSettings'
import { api } from './api'
import AuthScreen from './AuthScreen'
import LandingPage from './LandingPage'
import Overview from './Overview'
import ProjectHealth from './ProjectHealth'
import ProjectsPage from './ProjectsPage'
import StudentLayout from './StudentLayout'
import TaskSuggestions from './TaskSuggestions'
import { taskStatuses as statuses } from './task-statuses'
import './styles.css'

function Board({ project, user, request }) {
  const [board, setBoard] = useState(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [syncingTask, setSyncingTask] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [feedback, setFeedback] = useState('')
  const [showGitHubReminder, setShowGitHubReminder] = useState(false)
  const path = '/projects/' + project.id + '/tasks'
  const settingsPath = '/settings?project=' + project.id
  const isLead = project.created_by === user.id
  const githubConfigured = board?.github_issue_configured

  useEffect(() => {
    let current = true
    request(path).then(
      (data) => { if (current) setBoard(data) },
      (failure) => { if (current) setError(failure.message) },
    )
    return () => { current = false }
  }, [request, path, attempt])

  async function save(url, method, body) {
    setPending(true)
    setError('')
    setFeedback('')
    try {
      const { task } = await request(url, { method, body })
      setBoard((previous) => ({
        ...previous,
        tasks: method === 'POST'
          ? [task, ...previous.tasks]
          : previous.tasks.map((item) => item.id === task.id ? task : item),
      }))
      if (method === 'POST') remindAboutGitHub(task)
      setFeedback(method === 'POST' ? 'Task created.' : 'Task status saved.')
      return true
    } catch (failure) {
      setError(failure.message)
      return false
    } finally {
      setPending(false)
    }
  }

  async function createTask(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = Object.fromEntries(new FormData(form))
    if (await save(path, 'POST', fields)) form.reset()
  }

  function addApprovedTask(task) {
    remindAboutGitHub(task)
    setBoard((previous) => ({
      ...previous,
      tasks: [task, ...previous.tasks.filter((item) => item.id !== task.id)],
    }))
  }

  function remindAboutGitHub(task) {
    if (task.github_issue_needs_setup && !board.tasks.some((item) => item.github_issue_needs_setup)) {
      setShowGitHubReminder(true)
    }
  }

  async function retryIssue(taskId) {
    setSyncingTask(taskId)
    setError('')
    try {
      const { task } = await request(path + '/' + taskId + '/github-issue', { method: 'POST' })
      setBoard((previous) => ({
        ...previous,
        tasks: previous.tasks.map((item) => item.id === task.id ? task : item),
      }))
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSyncingTask(null)
    }
  }

  if (!board) {
    return error ? (
      <div>
        <p role="alert">{error}</p>
        <button onClick={() => { setError(''); setAttempt(attempt + 1) }}>Retry board</button>
      </div>
    ) : <p role="status">Loading tasks…</p>
  }

  return (
    <>
      <section className="project-heading">
        <h1>{project.name}</h1>
        {project.description && <p>{project.description}</p>}
      </section>
      {isLead && (
        <details className="create-task">
          <summary>Create task</summary>
          <form onSubmit={createTask}>
            <label>Title<input name="title" maxLength={200} required /></label>
            <label>Assignee
              <select name="assignee_id" defaultValue="" required>
                <option value="" disabled>Choose a teammate</option>
                {board.members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
              </select>
            </label>
            <label>Description <span>(optional)</span><textarea name="description" maxLength={10000} rows={2} /></label>
            <button disabled={pending}>Create task</button>
          </form>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      <p className="feedback" role="status">{feedback}</p>
      {showGitHubReminder && (
        <section className="github-prompt">
          <p role="status">Your task is on the Board. Set up GitHub to create an issue for it.</p>
          <div className="github-actions">
            <a href={settingsPath}>Set up GitHub Issues</a>
            <button type="button" className="suggestion-secondary"
              onClick={() => setShowGitHubReminder(false)}>Not now</button>
          </div>
        </section>
      )}
      {isLead && <TaskSuggestions project={project} members={board.members} request={request} onTaskApproved={addApprovedTask} />}
      <section className="board" aria-label="Task board">
        {statuses.map(([status, label]) => {
          const tasks = board.tasks.filter((task) => task.status === status)
          return (
            <section key={status} className="column" data-status={status}>
              <h2>{label} <span>{tasks.length}</span></h2>
              {tasks.length === 0 && <p className="empty">No tasks</p>}
              {tasks.map((task) => (
                <article key={task.id} className="task">
                  <h3>{task.title}</h3>
                  {task.description && <p>{task.description}</p>}
                  <p className="assignee">{task.assignee?.name ?? 'Unassigned'}</p>
                  {task.github_issue_url && (
                    <p><a href={task.github_issue_url} target="_blank" rel="noreferrer">
                      GitHub issue #{task.github_issue_url.split('/').at(-1)}
                    </a></p>
                  )}
                  {task.github_issue_error && (
                    <div className="task-issue-sync">
                      <p role="status">{task.github_issue_needs_setup && isLead && githubConfigured
                        ? 'Retry to create the GitHub issue.'
                        : task.github_issue_error}</p>
                      {task.github_issue_needs_setup && isLead && !githubConfigured && (
                        <p><a href={settingsPath}>Set up GitHub Issues</a></p>
                      )}
                      {isLead && (
                        <button type="button" disabled={pending || syncingTask !== null}
                          onClick={() => retryIssue(task.id)}>
                          {syncingTask === task.id ? 'Checking GitHub…' : 'Retry GitHub issue'}
                        </button>
                      )}
                    </div>
                  )}
                  {task.assignee_id === user.id && (
                    <label>Status
                      <select aria-label={'Status for ' + task.title} value={task.status} disabled={pending || syncingTask === task.id}
                        onChange={(event) => save(path + '/' + task.id, 'PATCH', { status: event.target.value })}>
                        {statuses.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                      </select>
                    </label>
                  )}
                </article>
              ))}
            </section>
          )
        })}
      </section>
    </>
  )
}

function Workspace({ token, onSignOut }) {
  const pathname = window.location.pathname
  const startPage = pathname === '/' && !new URLSearchParams(window.location.search).has('project')
    ? 'Overview' : 'Board'
  const page = {
    '/overview': 'Overview', '/projects': 'Projects', '/project-health': 'Project health', '/settings': 'Settings',
  }[pathname] ?? startPage
  const [workspace, setWorkspace] = useState(null)
  const [selected, setSelected] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [skippingGitHub, setSkippingGitHub] = useState(false)
  const [githubError, setGitHubError] = useState('')
  const [request] = useState(() => async (path, options) => {
    try {
      return await api(path, token, options)
    } catch (failure) {
      if (failure.status === 401) onSignOut()
      throw failure
    }
  })

  useEffect(() => {
    let current = true
    Promise.all([request('/user'), request('/projects')]).then(
      ([{ user, github }, { projects }]) => {
        if (current) {
          if (user.role === 'admin') {
            window.location.replace('/admin/')
            return
          }
          const id = Number(new URLSearchParams(window.location.search).get('project'))
          setWorkspace({ user, github, projects })
          setSelected(projects.find((project) => project.id === id)?.id ?? projects[0]?.id ?? null)
        }
      },
      (failure) => { if (current) setError(failure.message) },
    )
    return () => { current = false }
  }, [request, attempt])

  async function signOut() {
    try {
      await request('/logout', { method: 'POST' })
      onSignOut()
    } catch (failure) {
      setError(failure.message)
    }
  }

  const project = workspace?.projects.find((item) => item.id === selected)
  const githubConfigured = workspace?.github.token_saved || workspace?.github.server_configured

  function setGitHubSettings(github) {
    setWorkspace((previous) => ({ ...previous, github }))
  }

  async function skipGitHubSetup() {
    setSkippingGitHub(true)
    setGitHubError('')
    try {
      const { github } = await request('/user/github-issues', {
        method: 'PATCH',
        body: { action: 'skip' },
      })
      setGitHubSettings(github)
    } catch (failure) {
      setGitHubError(failure.message)
    } finally {
      setSkippingGitHub(false)
    }
  }

  function addProject(newProject) {
    setWorkspace((previous) => ({
      ...previous,
      projects: [newProject, ...previous.projects.filter((item) => item.id !== newProject.id)],
    }))
    setSelected(newProject.id)
  }

  return (
    <StudentLayout user={workspace?.user} project={project} page={page} onSignOut={signOut}>
      <main className="workspace">
        {error && <p role="alert">{error}</p>}
        {new URLSearchParams(window.location.search).get('notice') === 'admin-required' && (
          <p className="github-prompt" role="status">Administrator access is required. You’re signed in to the student workspace.</p>
        )}
        {!workspace && (error
          ? <button onClick={() => { setError(''); setAttempt(attempt + 1) }}>Retry</button>
          : <p role="status">Loading projects…</p>)}
        {workspace && page !== 'Settings' && !githubConfigured && !workspace.github.setup_skipped && (
          <section className="github-prompt github-onboarding">
            <div>
              <h2>Set up GitHub Issues</h2>
              <p>Connect your GitHub token to turn tasks in projects you lead into GitHub issues.</p>
            </div>
            <div className="github-actions">
              <a href={'/settings' + (project ? '?project=' + project.id : '')}>Set up GitHub Issues</a>
              <button type="button" className="suggestion-secondary" disabled={skippingGitHub}
                onClick={skipGitHubSetup}>Skip for now</button>
            </div>
            {githubError && <p role="alert">{githubError}</p>}
          </section>
        )}
        {workspace && page === 'Settings' && (
          <AccountSettings user={workspace.user} github={workspace.github} request={request} project={project}
            onGitHubUpdate={setGitHubSettings}
            onProfileUpdate={(user) => setWorkspace((previous) => ({ ...previous, user }))} />
        )}
        {workspace && page === 'Overview' && (
          <Overview project={project} projects={workspace.projects} user={workspace.user}
            request={request} onSelect={setSelected} />
        )}
        {workspace && page === 'Projects' && (
          <ProjectsPage request={request} projects={workspace.projects} user={workspace.user}
            project={project} onSelect={setSelected} onJoin={addProject} />
        )}
        {workspace && page === 'Project health' && (
          <ProjectHealth project={project} projects={workspace.projects} request={request} onSelect={setSelected} />
        )}
        {workspace?.projects.length === 0 && page === 'Board' && (
          <p>You are not a member of any projects yet. <a href="/projects">Open Projects</a></p>
        )}
        {project && page === 'Board' && (
          <>
            <label className="project-picker">Project
              <select value={selected} onChange={(event) => setSelected(Number(event.target.value))}>
                {workspace.projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <Board key={project.id} project={project} user={workspace.user} request={request} />
          </>
        )}
      </main>
    </StudentLayout>
  )
}

export default function App() {
  const [token, setToken] = useState(readSession)
  const { pathname, search } = window.location
  const registration = pathname === '/signup'
  const signInPage = pathname === '/login'
  const params = new URLSearchParams(search)
  const adminRequested = params.get('area') === 'admin'

  async function startSession({ token: nextToken, user }) {
    if (token) await api('/logout', token, { method: 'POST' }).catch(() => {})
    saveSession(nextToken)
    if (user.role === 'admin') {
      const route = params.get('adminRoute')
      window.location.replace('/admin/' + (route?.startsWith('#/') ? route : ''))
      return
    }
    if (registration || signInPage) {
      window.location.replace(adminRequested && !registration ? '/overview?notice=admin-required' : '/overview')
      return
    }
    setToken(nextToken)
  }

  function endSession() {
    clearSession()
    setToken(null)
  }

  if (pathname === '/' && !params.has('project')) {
    return <LandingPage signedIn={Boolean(token)} />
  }

  if (token && !registration && !signInPage) {
    return <Workspace key={token} token={token} onSignOut={endSession} />
  }

  return <AuthScreen registration={registration} adminRequested={adminRequested} onSession={startSession} />
}
