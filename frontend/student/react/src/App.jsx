import PageSkeleton from '../../../PageSkeleton'
import { avatarStyle } from '../../../avatar'
import { useEffect, useRef, useState } from 'react'
import { clearSession, readSession, saveSession } from '../../../session'
import AccountSettings from './AccountSettings'
import SkillsProfile from './SkillsProfile'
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

function Board({ projects, user, request }) {
  const initialProject = projects.find((item) => String(item.id) === new URLSearchParams(location.search).get('project'))
  const [filter, setFilter] = useState(initialProject?.id ?? '')
  const [creating, setCreating] = useState(false)
  const composer = useRef(null)
  const manualForm = useRef(null)
  const [confirmation, setConfirmation] = useState(null)
  const [aiDirty, setAiDirty] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiVisited, setAiVisited] = useState(false)
  const [aiMode, setAiMode] = useState(false)
  const [mine, setMine] = useState(false)
  const [boards, setBoards] = useState(null)
  const taskDialog = useRef(null)
  const editForm = useRef(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [editing, setEditing] = useState(false)
  const [opened, setOpened] = useState(null)
  const [dragging, setDragging] = useState(null)
  const [target, setTarget] = useState(null)
  const leads = projects.filter((item) => item.created_by === user.id)
  const [creationId, setCreationId] = useState(leads[0]?.id)
  const project = projects.find((item) => item.id === (filter || creationId)) ?? projects[0]
  const board = boards?.[project.id]
  const path = '/projects/' + project.id + '/tasks'
  const settingsPath = '/settings?project=' + project.id
  const isLead = project.created_by === user.id
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [syncingTask, setSyncingTask] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [feedback, setFeedback] = useState('')
  const [showGitHubReminder, setShowGitHubReminder] = useState(false)

  useEffect(() => {
    if (creating && composer.current && !composer.current.open) composer.current.showModal()
  }, [creating])

  useEffect(() => {
    if (opened && taskDialog.current && !taskDialog.current.open) taskDialog.current.showModal()
  }, [opened])

  function setBoard(update, projectId = project.id) {
    setBoards((previous) => ({ ...previous, [projectId]: update(previous[projectId]) }))
  }

  useEffect(() => {
    let current = true
    request('/board').then(
      ({ boards: nextBoards }) => {
        if (!current) return
        if (projects.some((item) => !nextBoards[item.id])) {
          setBoards(null)
          setError('Your project access changed. Refresh the workspace to update your projects.')
          return
        }
        setBoards(nextBoards)
      },
      (failure) => { if (current) setError(failure.message) },
    )
    return () => { current = false }
  }, [request, projects, attempt])

  async function save(url, method, body, projectId = project.id) {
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
      }), projectId)
      if (method === 'POST') remindAboutGitHub(task)
      setFeedback(method === 'POST' ? 'Task created.' : 'Task saved.')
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
    if (await save(path, 'POST', fields)) {
      form.reset()
    }
  }

  function finishDraft(action) {
    setConfirmation(null)
    setAiDirty(false)
    if (action.type === 'close') {
      composer.current.close()
    } else {
      setCreationId(action.projectId)
      setFeedback('')
    }
  }

  function requestDraftExit(action) {
    if (pending || aiBusy) return
    const manualDirty = Array.from(new FormData(manualForm.current).values()).some(Boolean)
    if (manualDirty || aiDirty) setConfirmation(action)
    else finishDraft(action)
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

  async function retryIssue(taskId, projectId) {
    setSyncingTask(taskId)
    setError('')
    try {
      const { task } = await request('/projects/' + projectId + '/tasks/' + taskId + '/github-issue', { method: 'POST' })
      setBoard((previous) => ({
        ...previous,
        tasks: previous.tasks.map((item) => item.id === task.id ? task : item),
      }), projectId)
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
    ) : <PageSkeleton page="Board" label="Loading task board" />
  }

  const visibleTasks = projects.filter((item) => !filter || item.id === filter)
    .flatMap((item) => boards[item.id].tasks.map((task) => ({ ...task, project_id: item.id, project_name: item.name })))
    .filter((task) => !mine || task.assignee_id === user.id)
  const task = visibleTasks.find((item) => item.id === opened)
  const owner = projects.find((item) => item.id === task?.project_id)
  const move = (item, status) => save('/projects/' + item.project_id + '/tasks/' + item.id,
    'PATCH', { status }, item.project_id)

  async function deleteTask() {
    if (pending) return
    setPending(true)
    setError('')
    try {
      await request('/projects/' + owner.id + '/tasks/' + task.id, { method: 'DELETE' })
      setBoard((previous) => ({
        ...previous, tasks: previous.tasks.filter((item) => item.id !== task.id),
      }), owner.id)
      setOpened(null)
      setFeedback('Task deleted.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
      setConfirmDelete(false)
    }
  }

  function finishCardExit(action) {
    setConfirmation(null)
    setEditing(false)
    if (action.type === 'closeCard') taskDialog.current.close()
  }

  function requestCardExit(type) {
    if (editing && pending) return
    const action = { type }
    const dirty = editing && Array.from(new FormData(editForm.current)).some(([field, value]) =>
      value !== String(task[field] ?? '').replace(/\r\n?/g, '\n'))
    if (dirty) setConfirmation(action)
    else finishCardExit(action)
  }

  return (
    <>
      <div className="board-controls">
      <h1>Board</h1>
      <div className="board-toolbar">
        <select aria-label="Project filter" value={filter} onChange={(event) => { setFilter(Number(event.target.value) || ''); setShowGitHubReminder(false) }}>
          <option value="">All projects</option>
          {projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <select aria-label="Assignment filter" value={mine ? 'mine' : 'all'} onChange={(event) => setMine(event.target.value === 'mine')}>
          <option value="all">All tasks</option><option value="mine">Assigned to me</option>
        </select>
        {isLead && <button className="board-create" aria-haspopup="dialog" onClick={() => { setError(''); setAiMode(false); setAiVisited(false); setFeedback(''); setCreating(true) }}>
          + Create task
        </button>}
      </div>
      {isLead && creating && (
        <dialog className="task-composer" aria-labelledby="composer-title" closedby="closerequest"
          ref={composer}
          onCancel={(event) => { event.preventDefault(); requestDraftExit({ type: 'close' }) }}
          onClose={() => setCreating(false)}>
          <header><h2 id="composer-title">Create task</h2>
            <button className="composer-close" aria-label="Close" disabled={pending || aiBusy} onClick={() => requestDraftExit({ type: 'close' })}>&#215;</button>
          </header>
          <label className="composer-switch">
            <input type="checkbox" role="switch" checked={aiMode} disabled={pending || aiBusy}
              onChange={(event) => { setAiMode(event.target.checked); setAiVisited(true) }} /> AI suggestions
          </label>
          {!filter && <label>Project<select value={creationId} disabled={pending || aiBusy} onChange={(event) => {
            requestDraftExit({ type: 'project', projectId: Number(event.target.value) })
          }}>
            {leads.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>}
          <form ref={manualForm} key={project.id} hidden={aiMode} onSubmit={createTask}>
            <label>Title<input name="title" maxLength={200} required /></label>
            <label>Assignee
              <select name="assignee_id" defaultValue="">
                <option value="">Assign later</option>
                {board.members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
              </select>
            </label>
            <label>Description <span>(optional)</span><textarea name="description" maxLength={10000} rows={2} /></label>
            <button disabled={pending}>Create task</button>
          </form>
          <div hidden={!aiMode}>{aiVisited && <TaskSuggestions key={project.id} project={project} members={board.members} request={request} onTaskApproved={addApprovedTask} onBusy={setAiBusy} onDirty={setAiDirty} />}</div>
          {feedback && <p role="status">{feedback}</p>}
          {error && <p role="alert">{error}</p>}
        </dialog>
      )}
      {confirmation && <dialog className="draft-confirmation" aria-labelledby="discard-title"
        ref={(node) => { if (node && !node.open) node.showModal() }}
        onClose={() => setConfirmation(null)}>
        <h2 id="discard-title">Discard unsaved changes?</h2>
        <div>
          <button autoFocus onClick={(event) => event.currentTarget.closest('dialog').close()}>Keep editing</button>
          <button className="suggestion-secondary" onClick={() => {
            if (confirmation.type === 'closeCard' || confirmation.type === 'cancelEdit') finishCardExit(confirmation)
            else finishDraft(confirmation)
          }}>Discard</button>
        </div>
      </dialog>}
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
      </div>
      <section className="board" aria-label="Task board">
        {statuses.map(([status, label]) => {
          const tasks = visibleTasks.filter((task) => task.status === status)
          return (
            <section key={status} className="column" data-status={status} data-over={target === status}
              onDragOver={(event) => { if (dragging) { event.preventDefault(); setTarget(status) } }}
              onDrop={(event) => {
                event.preventDefault()
                if (dragging && dragging.status !== status) move(dragging, status)
                setDragging(null)
                setTarget(null)
              }}>
              <h2>{label} <span>{tasks.length}</span></h2>
              <div className="column-cards">
                {tasks.length === 0 && <p className="empty">No tasks</p>}
                {tasks.map((task) => {
                  const isNew = Date.parse(task.created_at) > Date.now() - 24 * 60 * 60 * 1000
                  const assignedToMe = task.assignee_id === user.id
                  const assignee = assignedToMe ? user.name : task.assignee?.name
                  const initials = assignee?.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase()
                  const draggable = assignedToMe && !pending && syncingTask === null
                  return (
                    <button key={task.id} className="task board-card" title={task.title} data-mine={assignedToMe}
                      aria-label={task.title + (filter ? '' : ', ' + task.project_name) + (isNew ? ', new, ' : ', ') + (assignedToMe ? 'assigned to you' : assignee ?? 'Unassigned')}
                      onClick={() => { setEditing(false); setOpened(task.id) }} draggable={draggable}
                      onDragStart={(event) => { event.dataTransfer.setData('text/plain', String(task.id)); setDragging(task) }}
                      onDragEnd={() => { setDragging(null); setTarget(null) }}>
                      {!filter && <span className="card-project" title={task.project_name}>{task.project_name}</span>}
                      <span className="card-heading">
                        <strong>{task.title}</strong>
                        {draggable && <span className="card-grip" aria-hidden="true" />}
                      </span>
                      <span className="card-meta">
                        {initials && <span className="card-initials" title={assignee} style={avatarStyle(task.assignee_id)} aria-hidden="true">{initials}</span>}
                        <span className="card-assignee-name">{assignee ?? 'Unassigned'}</span>
                        {isNew && <span className="card-new" title="Created in the last 24 hours">New</span>}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>
          )
        })}
      </section>
      {task && <dialog className="task-detail" aria-labelledby="task-detail-title" ref={taskDialog}
        onCancel={(event) => { event.preventDefault(); requestCardExit('closeCard') }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return
          const bounds = event.currentTarget.getBoundingClientRect()
          if (event.clientX < bounds.left || event.clientX >= bounds.right ||
              event.clientY < bounds.top || event.clientY >= bounds.bottom) requestCardExit('closeCard')
        }}
        onClose={() => setOpened(null)}>
        <button className="detail-close" aria-label="Close details" onClick={() => requestCardExit('closeCard')}>&#215;</button>
        <small>{owner.name}</small><h2 id="task-detail-title">{task.title}</h2>
        {editing ? (
          <form ref={editForm} onSubmit={async (event) => {
            event.preventDefault()
            const fields = Object.fromEntries(new FormData(event.currentTarget))
            if (await save('/projects/' + owner.id + '/tasks/' + task.id + '/details', 'PATCH', fields, owner.id)) setEditing(false)
          }}>
            <label>Title<input name="title" defaultValue={task.title} required maxLength={200} /></label>
            <label>Description<textarea name="description" defaultValue={task.description ?? ''} maxLength={10000} /></label>
            <label>Assignee<select name="assignee_id" defaultValue={task.assignee_id ?? ''}>
              <option value="">Unassigned</option>
              {boards[owner.id].members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
            </select></label>
            <div className="suggestion-actions">
              <button disabled={pending}>Save changes</button>
              <button type="button" className="suggestion-secondary" disabled={pending} onClick={() => requestCardExit('cancelEdit')}>Cancel</button>
            </div>
          </form>
        ) : <>
                  {task.description && <p>{task.description}</p>}
                  <p className="assignee">{task.assignee?.name ?? 'Unassigned'}</p>
                  {task.github_issue_url && (
                    <p><a href={task.github_issue_url} target="_blank" rel="noreferrer">
                      GitHub issue #{task.github_issue_url.split('/').at(-1)}
                    </a></p>
                  )}
                  {task.github_issue_error && (
                    <div className="task-issue-sync">
                      <p role="status">{task.github_issue_needs_setup && (owner.created_by === user.id) && boards[owner.id].github_issue_configured
                        ? 'Retry to create the GitHub issue.'
                        : task.github_issue_error}</p>
                      {task.github_issue_needs_setup && (owner.created_by === user.id) && !boards[owner.id].github_issue_configured && (
                        <p><a href={'/settings?project=' + owner.id}>Set up GitHub Issues</a></p>
                      )}
                      {(owner.created_by === user.id) && (
                        <button type="button" disabled={pending || syncingTask !== null}
                          onClick={() => retryIssue(task.id, owner.id)}>
                          {syncingTask === task.id ? 'Checking GitHub…' : 'Retry GitHub issue'}
                        </button>
                      )}
                    </div>
                  )}
                  {task.assignee_id === user.id && (
                    <label>Status
                      <select aria-label={'Status for ' + task.title} value={task.status} disabled={pending || syncingTask === task.id}
                        onChange={(event) => move(task, event.target.value)}>
                        {statuses.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                      </select>
                    </label>
                  )}
          {owner.created_by === user.id && <div className="task-detail-actions">
            <button disabled={pending || syncingTask !== null} onClick={() => setEditing(true)}>Edit task</button>
            <button className="delete-task-link" disabled={pending || syncingTask !== null}
              onClick={() => setConfirmDelete(true)}>Delete task</button>
          </div>}
        </>}
        {error && <p role="alert">{error}</p>}
      </dialog>}
      {task && confirmDelete && <dialog className="draft-confirmation" aria-labelledby="delete-task-title"
        ref={(node) => { if (node && !node.open) node.showModal() }}
        onCancel={(event) => { if (pending) event.preventDefault() }}
        onClose={() => setConfirmDelete(false)}>
        <h2 id="delete-task-title">Delete task?</h2>
        <p>This permanently deletes <strong>{task.title}</strong> from {owner.name}.</p>
        {task.github_issue_url && <p>The linked GitHub issue stays on GitHub.</p>}
        <div>
          <button autoFocus disabled={pending} className="suggestion-secondary"
            onClick={(event) => event.currentTarget.closest('dialog').close()}>Keep task</button>
          <button className="confirm-task-delete" disabled={pending} onClick={deleteTask}>
            {pending ? 'Deleting…' : 'Delete task'}
          </button>
        </div>
      </dialog>}
    </>
  )
}

function Workspace({ token, onSignOut }) {
  const [route, setRoute] = useState(() => window.location.pathname + window.location.search + window.location.hash)
  const locationUrl = new URL(route, window.location.origin)
  const pathname = locationUrl.pathname
  const startPage = pathname === '/' && !locationUrl.searchParams.has('project')
    ? 'Overview' : 'Board'
  const page = {
    '/skills': 'Skills Profile',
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
      if (failure.status === 401 || (failure.status === 403 && failure.message === 'Your account is not active.')) onSignOut()
      throw failure
    }
  })

  useEffect(() => {
    let current = true
    request('/workspace').then(
      ({ user, github, projects }) => {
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

  function applyRoute(url) {
    const id = Number(url.searchParams.get('project'))
    if (id && workspace?.projects.some((item) => item.id === id)) setSelected(id)
    setRoute(url.pathname + url.search + url.hash)
  }

  function navigate(url) {
    const next = url.pathname + url.search + url.hash
    if (next === route) return
    window.history.pushState(null, '', next)
    applyRoute(url)
    window.scrollTo(0, 0)
  }

  useEffect(() => {
    function onPopState() {
      const url = new URL(window.location.href)
      const id = Number(url.searchParams.get('project'))
      if (id && workspace?.projects.some((item) => item.id === id)) setSelected(id)
      setRoute(url.pathname + url.search + url.hash)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [workspace?.projects])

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
    <StudentLayout user={workspace?.user} project={project} page={page} onSignOut={signOut} onNavigate={navigate} loading={!workspace && !error}>
      <main className={page === 'Board' ? 'workspace board-workspace' : 'workspace'}>
        {error && <p role="alert">{error}</p>}
        {new URLSearchParams(window.location.search).get('notice') === 'admin-required' && (
          <p className="github-prompt" role="status">Administrator access is required. You’re signed in to the student workspace.</p>
        )}
        {!workspace && (error
          ? <button onClick={() => { setError(''); setAttempt(attempt + 1) }}>Retry</button>
          : <PageSkeleton page={page} label={'Loading ' + page.toLowerCase()} />)}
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
        {workspace && page === 'Skills Profile' && (
          <SkillsProfile key={locationUrl.search} memberId={locationUrl.searchParams.get('member') ?? String(workspace.user.id)}
            user={workspace.user} request={request} project={project} />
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
          <Board key={locationUrl.search} projects={workspace.projects} user={workspace.user} request={request} />
        )}
      </main>
      {workspace && page === 'Board' && <footer className="board-footer"><a href="/">TeamFlow</a></footer>}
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
