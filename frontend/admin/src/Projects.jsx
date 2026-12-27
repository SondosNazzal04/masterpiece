import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { adminFeatures } from './admin-features'
import GitHubPanel from './GitHubPanel'
import { formatDate, listPath, useResource } from './resources'
import { ConfirmAction, Empty, FormErrors, LoadState, Pagination, Progress, Status, Table } from './workspace'
import UserPicker from './UserPicker'

const statuses = { active: 'Active', ended: 'Ended' }

export function ProjectList({ request }) {
  const [params] = useSearchParams()
  const [filters, setFilters] = useState({ search: '', status: '', github: params.get('github') ?? '' })
  const [page, setPage] = useState(1)
  const resource = useResource(request, listPath('/projects', filters, page))
  const message = useLocation().state?.message

  function filter(event) {
    const { name, value } = event.target
    setFilters({ ...filters, [name]: value })
    setPage(1)
  }

  return <>
    <div className="page-heading split-heading">
      <div><h1>Projects</h1><p className="muted">Monitor project delivery, teams, and repository adoption across TeamFlow.</p></div>
      <Link className="button" to="/projects/new">New project</Link>
    </div>
    {message && <p className="notice" role="status">{message}</p>}
    <section className="panel">
      <div className="filters">
        <label>Search projects<input type="search" name="search" value={filters.search} onChange={filter} placeholder="Project name" /></label>
        <label>Status<select name="status" value={filters.status} onChange={filter}>
          <option value="">All statuses</option>
          {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>GitHub<select name="github" value={filters.github} onChange={filter}>
          <option value="">All projects</option><option value="linked">Repository linked</option><option value="unlinked">No repository linked</option>
        </select></label>
      </div>
      <LoadState resource={resource} label="Loading projects…">
        {(result) => <>
          {result.data.length ? <Table headings={['Project', 'Leader', 'Members', 'Deadline', 'Status', 'Progress', 'GitHub', 'Last task update']}>
            {result.data.map((project) => <tr key={project.id}>
              <td><Link to={`/projects/${project.id}`}>{project.name}</Link></td>
              <td>{project.leader?.name ?? '—'}</td><td>{project.members_count}</td>
              <td>{formatDate(project.deadline)}</td><td><Status value={project.status} /></td>
              <td><Progress finished={project.completed_tasks_count} total={project.tasks_count} /></td>
              <td><Status value={project.github_connected ? 'linked' : 'unlinked'} /></td>
              <td>{formatDate(project.tasks_max_updated_at)}</td>
            </tr>)}
          </Table> : <Empty>No projects match these filters.</Empty>}
          <Pagination result={result} setPage={setPage} />
        </>}
      </LoadState>
    </section>
  </>
}

export function ProjectDetail({ request }) {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const resource = useResource(request, `/projects/${id}`)
  const [deleting, setDeleting] = useState(false)
  const [message, setMessage] = useState(location.state?.message ?? '')
  const [chosenMember, setChosenMember] = useState(null)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState(null)

  async function addMember(event) {
    event.preventDefault()
    if (!chosenMember) return
    setAdding(true)
    setError(null)
    try {
      await request(`/projects/${id}/members/${chosenMember.id}`, { method: 'PUT' })
      setMessage(`${chosenMember.name} added to the project.`)
      setChosenMember(null)
      resource.reload()
    } catch (failure) {
      setError(failure)
    } finally {
      setAdding(false)
    }
  }

  async function deleteProject() {
    await request(`/projects/${id}`, { method: 'DELETE' })
    navigate('/projects', { replace: true, state: { message: 'Project deleted.' } })
  }

  return <>
    <Link className="back-link" to="/projects">← Projects</Link>
    {message && <p className="notice" role="status">{message}</p>}
    <LoadState resource={resource} label="Loading project…">
      {({ project }) => <>
        <div className="page-heading split-heading">
          <h1>{project.name}</h1>
          <div className="actions">
            <Link className="button" to="/reports" state={{ project: { id: project.id, name: project.name } }}>Project health</Link>
            <Link className="button" to="/tasks" state={{ project: { id: project.id, name: project.name } }}>View tasks</Link>
            <Link className="button" to={`/projects/${id}/edit`}>Edit project</Link>
            <button className="danger-outline" onClick={() => setDeleting(true)}>Delete project</button>
          </div>
        </div>
        <div className="two-panels">
          <section className="panel">
            <h2>Project details</h2>
            <dl className="details">
              <div><dt>Leader</dt><dd>{project.leader ? <Link to={`/users/${project.leader.id}`}>{project.leader.name}</Link> : '—'}</dd></div>
              <div><dt>Deadline</dt><dd>{formatDate(project.deadline)}</dd></div>
              <div><dt>Status</dt><dd><Status value={project.status} /></dd></div>
              <div><dt>Task progress</dt><dd><Progress finished={project.completed_tasks_count} total={project.tasks_count} /></dd></div>
              <div><dt>Last task update</dt><dd>{formatDate(project.tasks_max_updated_at)}</dd></div>
              {!adminFeatures.commitActivity && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/i.test(project.github_url ?? '') && (
                <div><dt>Repository</dt><dd><a href={project.github_url} target="_blank" rel="noreferrer">Open on GitHub</a></dd></div>
              )}
            </dl>
            {project.description && <p className="description">{project.description}</p>}
          </section>
          <section className="panel">
            <h2>Members</h2>
            {project.members.length ? <Table headings={['Member', 'Account status']}>
              {project.members.map((member) => <tr key={member.id}>
                <td><Link to={`/users/${member.id}`}>{member.name}</Link><small>@{member.username}</small></td>
                <td><Status value={member.status} /></td>
              </tr>)}
            </Table> : <Empty>No members yet.</Empty>}
            <form className="form-stack" onSubmit={addMember}>
              <UserPicker request={request} label="Member to add" selected={chosenMember} onSelect={setChosenMember} exclude={project.members.map((member) => member.id)} />
              <FormErrors error={error} />
              <div><button disabled={!chosenMember || adding}>{adding ? 'Adding…' : 'Add member'}</button></div>
            </form>
          </section>
        </div>
        {adminFeatures.commitActivity && <GitHubPanel key={`${project.id}:${project.github_url ?? ''}`} project={project} request={request} />}
        {deleting && <ConfirmAction title="Delete project" action="Delete project" danger
          onCancel={() => setDeleting(false)} onConfirm={deleteProject}>
          Delete {project.name}? This also deletes its memberships, invitations, tasks, and related records.
        </ConfirmAction>}
      </>}
    </LoadState>
  </>
}

export function ProjectEditRoute({ request }) {
  const { id } = useParams()
  const resource = useResource(request, `/projects/${id}`)
  return <LoadState resource={resource} label="Loading project…">
    {({ project }) => <ProjectForm key={project.id} request={request} project={project} />}
  </LoadState>
}

export function ProjectForm({ request, project }) {
  const navigate = useNavigate()
  const [leader, setLeader] = useState(project?.leader ?? null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(null)
  const back = project ? `/projects/${project.id}` : '/projects'

  async function submit(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setPending(true)
    setError(null)
    try {
      const { project: saved } = await request(project ? `/projects/${project.id}` : '/projects', {
        method: project ? 'PATCH' : 'POST',
        body: { ...fields, deadline: fields.deadline || null, created_by: leader?.id },
      })
      navigate(`/projects/${saved.id}`, { replace: true, state: { message: project ? 'Project updated.' : 'Project created.' } })
    } catch (failure) {
      setError(failure)
    } finally {
      setPending(false)
    }
  }

  return <>
    <Link className="back-link" to={back}>← {project ? 'Project details' : 'Projects'}</Link>
    <div className="page-heading"><h1>{project ? 'Edit project' : 'New project'}</h1></div>
    <section className="panel form-panel">
      <form className="form-stack" onSubmit={submit}>
        <label>Project name<input name="name" required maxLength={255} defaultValue={project?.name} /></label>
        <label>Description<textarea name="description" rows={4} maxLength={10000} defaultValue={project?.description ?? ''} /></label>
        <div className="form-grid">
          <label>Deadline<input name="deadline" type="date" defaultValue={project?.deadline?.slice(0, 10)} /></label>
          <label>Status<select name="status" defaultValue={project?.status ?? 'active'}>
            {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
        </div>
        <UserPicker request={request} label="Project leader" selected={leader} onSelect={setLeader} required />
        <label>Public GitHub repository<input name="github_url" type="url" maxLength={255} defaultValue={project?.github_url ?? ''} placeholder="https://github.com/owner/repository" /></label>
        <FormErrors error={error} />
        <div className="actions">
          <button className="primary" disabled={pending}>{pending ? 'Saving…' : 'Save project'}</button>
          <Link to={back}>Cancel</Link>
        </div>
      </form>
    </section>
  </>
}
