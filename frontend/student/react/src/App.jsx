import { useEffect, useState } from 'react'
import { api, sessionKey } from './api'
import ProjectsPage from './ProjectsPage'
import StudentLayout from './StudentLayout'
import TaskSuggestions from './TaskSuggestions'
import './styles.css'

const statuses = [
  ['todo', 'To Do'],
  ['progress', 'In Progress'],
  ['review', 'In Review'],
  ['done', 'Done'],
]

function SignIn({ onSignIn }) {
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setPending(true)
    setError('')
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    try {
      const { token } = await api('/login', null, { method: 'POST', body: fields })
      onSignIn(token)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="sign-in">
      <h1>Sign in</h1>
      <form onSubmit={submit}>
        <label>Email<input type="email" name="email" autoComplete="username" required /></label>
        <label>Password<input type="password" name="password" autoComplete="current-password" required /></label>
        {error && <p role="alert">{error}</p>}
        <button disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  )
}

function Board({ project, user, request }) {
  const [board, setBoard] = useState(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [syncingTask, setSyncingTask] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [feedback, setFeedback] = useState('')
  const path = '/projects/' + project.id + '/tasks'
  const isLead = project.created_by === user.id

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
    setBoard((previous) => ({
      ...previous,
      tasks: [task, ...previous.tasks.filter((item) => item.id !== task.id)],
    }))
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
        <section className="create-task">
          <h2>Create task</h2>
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
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      <p className="feedback" role="status">{feedback}</p>
      {isLead && <TaskSuggestions project={project} members={board.members} request={request} onTaskApproved={addApprovedTask} />}
      <section className="board" aria-label="Task board">
        {statuses.map(([status, label]) => {
          const tasks = board.tasks.filter((task) => task.status === status)
          return (
            <section key={status} className="column">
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
                      <p role="status">{task.github_issue_error}</p>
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
  const page = window.location.pathname === '/projects' ? 'Projects' : 'Board'
  const [workspace, setWorkspace] = useState(null)
  const [selected, setSelected] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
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
      ([{ user }, { projects }]) => {
        if (current) {
          const id = Number(new URLSearchParams(window.location.search).get('project'))
          setWorkspace({ user, projects })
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
        {!workspace && (error
          ? <button onClick={() => { setError(''); setAttempt(attempt + 1) }}>Retry</button>
          : <p role="status">Loading projects…</p>)}
        {workspace && page === 'Projects' && (
          <ProjectsPage request={request} projects={workspace.projects} user={workspace.user}
            project={project} onSelect={setSelected} onJoin={addProject} />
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
  const [token, setToken] = useState(() => sessionStorage.getItem(sessionKey))

  function startSession(nextToken) {
    sessionStorage.setItem(sessionKey, nextToken)
    setToken(nextToken)
  }

  function endSession() {
    sessionStorage.removeItem(sessionKey)
    setToken(null)
  }

  if (token) {
    return <Workspace key={token} token={token} onSignOut={endSession} />
  }

  return (
    <>
      <header className="brand">TeamFlow</header>
      <SignIn onSignIn={startSession} />
    </>
  )
}
