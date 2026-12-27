import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { adminFeatures } from './admin-features'
import ProjectPicker from './ProjectPicker'
import UserPicker from './UserPicker'
import { formatDate, listPath, useResource } from './resources'
import { ConfirmAction, Empty, FormErrors, LoadState, Pagination, Status, Table } from './workspace'

const statuses = { todo: 'To do', progress: 'In progress', review: 'In review', done: 'Done' }
const priorities = { low: 'Low', medium: 'Medium', high: 'High' }

function Options({ items }) {
  return Object.entries(items).map(([value, label]) => <option key={value} value={value}>{label}</option>)
}

export function TaskList({ request }) {
  const location = useLocation()
  const [params] = useSearchParams()
  const attention = params.get('attention')
  const [filters, setFilters] = useState({
    search: '', status: '', priority: '',
    attention: attention === 'overdue' || (adminFeatures.blockers && attention === 'blocked') ? attention : '',
  })
  const [project, setProject] = useState(location.state?.project ?? null)
  const [assignee, setAssignee] = useState(null)
  const [page, setPage] = useState(1)
  const resource = useResource(request, listPath('/tasks', {
    ...filters, project_id: project?.id ?? '', assignee_id: assignee?.id ?? '',
  }, page))

  function filter(event) {
    const { name, value } = event.target
    setFilters({ ...filters, [name]: value })
    setPage(1)
  }

  return <>
    <div className="page-heading split-heading">
      <div><h1>Tasks</h1><p className="muted">Manage assignments, deadlines, and status across projects.</p></div>
      <Link className="button" to="/tasks/new" state={{ project }}>New task</Link>
    </div>
    {location.state?.message && <p className="notice" role="status">{location.state.message}</p>}
    <section className="panel">
      <div className="filters">
        <label>Search tasks<input type="search" name="search" value={filters.search} onChange={filter} placeholder="Task title" /></label>
        <label>Status<select name="status" value={filters.status} onChange={filter}>
          <option value="">All statuses</option><Options items={statuses} />
        </select></label>
        <label>Attention<select name="attention" value={filters.attention} onChange={filter}>
          <option value="">All tasks</option><option value="overdue">Overdue</option>
          {adminFeatures.blockers && <option value="blocked">Open blocker</option>}
        </select></label>
        <label>Priority<select name="priority" value={filters.priority} onChange={filter}>
          <option value="">All priorities</option><Options items={priorities} />
        </select></label>
      </div>
      <details className="filter-details" open={project ? true : undefined}>
        <summary>Filter by project or assignee</summary>
        <div className="form-grid">
          <ProjectPicker request={request} selected={project} onSelect={(selection) => { setProject(selection); setPage(1) }} />
          <UserPicker request={request} label="Assignee" emptyLabel="All assignees" selected={assignee} onSelect={(selection) => { setAssignee(selection); setPage(1) }} />
        </div>
      </details>
      <LoadState resource={resource} label="Loading tasks…">
        {(result) => <>
          {result.data.length ? <Table headings={['Task', 'Project', 'Assignee', 'Status', 'Priority', 'Due date', ...(adminFeatures.blockers ? ['Open blockers'] : [])]}>
            {result.data.map((task) => <tr key={task.id}>
              <td><Link to={`/tasks/${task.id}`}>{task.title}</Link></td>
              <td><Link to={`/projects/${task.project.id}`}>{task.project.name}</Link></td>
              <td>{task.assignee?.name ?? 'Unassigned'}</td><td><Status value={task.status} /></td>
              <td><Status value={task.priority} /></td><td>{formatDate(task.due_date)}</td>
              {adminFeatures.blockers && <td>{task.open_blockers_count}</td>}
            </tr>)}
          </Table> : <Empty>No tasks match these filters.</Empty>}
          <Pagination result={result} setPage={setPage} />
        </>}
      </LoadState>
    </section>
  </>
}

export function TaskDetail({ request }) {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const resource = useResource(request, `/tasks/${id}`)
  const [deleting, setDeleting] = useState(false)
  const [message, setMessage] = useState(location.state?.message ?? '')
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState(null)

  async function updateStatus(event) {
    event.preventDefault()
    const status = new FormData(event.currentTarget).get('status')
    setUpdating(true)
    setError(null)
    try {
      await request(`/tasks/${id}`, { method: 'PATCH', body: { status } })
      setMessage('Task status updated.')
      resource.reload()
    } catch (failure) {
      setError(failure)
    } finally {
      setUpdating(false)
    }
  }

  async function deleteTask() {
    await request(`/tasks/${id}`, { method: 'DELETE' })
    navigate('/tasks', { replace: true, state: { message: 'Task deleted.' } })
  }

  return <>
    <Link className="back-link" to="/tasks">← Tasks</Link>
    {message && <p className="notice" role="status">{message}</p>}
    <LoadState resource={resource} label="Loading task…">
      {({ task }) => <>
        <div className="page-heading split-heading">
          <h1>{task.title}</h1>
          <div className="actions">
            <Link className="button" to={`/tasks/${id}/edit`}>Edit task</Link>
            <button className="danger-outline" onClick={() => setDeleting(true)}>Delete task</button>
          </div>
        </div>
        <div className={adminFeatures.blockers ? 'two-panels' : 'form-panel'}>
          <section className="panel">
            <h2>Task details</h2>
            <dl className="details">
              <div><dt>Project</dt><dd><Link to={`/projects/${task.project.id}`}>{task.project.name}</Link></dd></div>
              <div><dt>Assignee</dt><dd>{task.assignee ? <Link to={`/users/${task.assignee.id}`}>{task.assignee.name}</Link> : 'Unassigned'}</dd></div>
              <div><dt>Priority</dt><dd><Status value={task.priority} /></dd></div>
              <div><dt>Due date</dt><dd>{formatDate(task.due_date)}</dd></div>
              <div><dt>Difficulty</dt><dd>{task.difficulty} / 5</dd></div>
            </dl>
            {task.description && <p className="description">{task.description}</p>}
            <form className="form-stack" onSubmit={updateStatus}>
              <div className="inline-form">
                <label>Task status<select name="status" defaultValue={task.status} key={task.status}>
                  <Options items={statuses} />
                </select></label>
                <button disabled={updating}>{updating ? 'Updating…' : 'Update status'}</button>
              </div>
              <FormErrors error={error} />
            </form>
          </section>
          {adminFeatures.blockers && <section className="panel">
            <h2>Blockers</h2>
            {task.blockers.length ? <Table headings={['Blocker', 'Status']}>
              {task.blockers.map((blocker) => <tr key={blocker.id}>
                <td><strong>{blocker.description}</strong><small>{blocker.reporter?.name} · {formatDate(blocker.created_at)}</small></td>
                <td><Status value={blocker.status} /></td>
              </tr>)}
            </Table> : <Empty>No blockers reported.</Empty>}
          </section>}
        </div>
        {deleting && <ConfirmAction title="Delete task" action="Delete task" danger
          onCancel={() => setDeleting(false)} onConfirm={deleteTask}>
          Delete {task.title}? This also deletes its related records.
        </ConfirmAction>}
      </>}
    </LoadState>
  </>
}

export function TaskEditRoute({ request }) {
  const { id } = useParams()
  const resource = useResource(request, `/tasks/${id}`)
  return <LoadState resource={resource} label="Loading task…">
    {({ task }) => <TaskForm key={task.id} request={request} task={task} />}
  </LoadState>
}

export function TaskForm({ request, task }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [project, setProject] = useState(task?.project ?? location.state?.project ?? null)
  const [assignee, setAssignee] = useState(task?.assignee ?? null)
  const [error, setError] = useState(null)
  const [pending, setPending] = useState(false)
  const projectDetails = useResource(request, project ? `/projects/${project.id}` : null)
  const members = projectDetails.data?.project.members ?? []
  const back = task ? `/tasks/${task.id}` : '/tasks'

  function selectProject(selection) {
    setProject(selection)
    setAssignee(null)
  }

  async function submit(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setPending(true)
    setError(null)
    try {
      const { task: saved } = await request(task ? `/tasks/${task.id}` : '/tasks', {
        method: task ? 'PATCH' : 'POST',
        body: { ...fields, project_id: project?.id, assignee_id: assignee?.id ?? null, due_date: fields.due_date || null },
      })
      navigate(`/tasks/${saved.id}`, { replace: true, state: { message: task ? 'Task updated.' : 'Task created.' } })
    } catch (failure) {
      setError(failure)
    } finally {
      setPending(false)
    }
  }

  return <>
    <Link className="back-link" to={back}>← {task ? 'Task details' : 'Tasks'}</Link>
    <div className="page-heading"><h1>{task ? 'Edit task' : 'New task'}</h1></div>
    <section className="panel form-panel">
      <form className="form-stack" onSubmit={submit}>
        <label>Task title<input name="title" required maxLength={200} defaultValue={task?.title} /></label>
        <label>Description<textarea name="description" rows={4} maxLength={10000} defaultValue={task?.description ?? ''} /></label>
        <div className="form-grid">
          <ProjectPicker request={request} selected={project} onSelect={selectProject} required />
          <div className="picker">
            <label>Assignee<select value={assignee?.id ?? ''} disabled={!project || !projectDetails.data}
              onChange={(event) => setAssignee(members.find((member) => member.id === Number(event.target.value)) ?? null)}>
              <option value="">Unassigned</option>
              {assignee && !members.some((member) => member.id === assignee.id) && <option value={assignee.id}>{assignee.name}</option>}
              {members.map((member) => <option key={member.id} value={member.id}>{member.name} (@{member.username})</option>)}
            </select></label>
            {project && !projectDetails.data && !projectDetails.error && <p className="muted" role="status">Loading project members…</p>}
            {projectDetails.error && <p className="alert" role="alert">Unable to load members. <button type="button" onClick={projectDetails.reload}>Try again</button></p>}
          </div>
        </div>
        <div className="form-grid">
          <label>Status<select name="status" defaultValue={task?.status ?? 'todo'}><Options items={statuses} /></select></label>
          <label>Priority<select name="priority" defaultValue={task?.priority ?? 'medium'}><Options items={priorities} /></select></label>
          <label>Due date<input name="due_date" type="date" defaultValue={task?.due_date?.slice(0, 10)} /></label>
          <label>Difficulty (1–5)<input name="difficulty" type="number" min={1} max={5} required defaultValue={task?.difficulty ?? 3} /></label>
        </div>
        <FormErrors error={error} />
        <div className="actions">
          <button className="primary" disabled={pending}>{pending ? 'Saving…' : 'Save task'}</button>
          <Link to={back}>Cancel</Link>
        </div>
      </form>
    </section>
  </>
}
