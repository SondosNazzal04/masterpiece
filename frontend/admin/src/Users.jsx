import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { formatDate, listPath, useResource } from './resources'
import { ConfirmAction, Empty, LoadState, Pagination, Status, Table } from './workspace'

export function UserList({ request }) {
  const [filters, setFilters] = useState({ search: '', role: '', status: '' })
  const [page, setPage] = useState(1)
  const resource = useResource(request, listPath('/users', filters, page))

  function filter(event) {
    const { name, value } = event.target
    setFilters({ ...filters, [name]: value })
    setPage(1)
  }

  return <>
    <div className="page-heading"><h1>Users</h1><p className="muted">Find accounts and review project involvement.</p></div>
    <section className="panel">
      <div className="filters">
        <label>Search users<input type="search" name="search" value={filters.search} onChange={filter} placeholder="Name, username, or email" /></label>
        <label>Role<select name="role" value={filters.role} onChange={filter}>
          <option value="">All roles</option><option value="user">User</option><option value="admin">Admin</option>
        </select></label>
        <label>Status<select name="status" value={filters.status} onChange={filter}>
          <option value="">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option>
        </select></label>
      </div>
      <LoadState resource={resource} label="Loading users…">
        {(result) => <>
          {result.data.length ? <Table headings={['User', 'Role', 'Status', 'Joined']}>
            {result.data.map((user) => <tr key={user.id}>
              <td><Link to={`/users/${user.id}`}>{user.name}</Link><small>{user.email}</small></td>
              <td><Status value={user.role} /></td><td><Status value={user.status} /></td><td>{formatDate(user.created_at)}</td>
            </tr>)}
          </Table> : <Empty>No users match these filters.</Empty>}
          <Pagination result={result} setPage={setPage} />
        </>}
      </LoadState>
    </section>
  </>
}

export function UserDetail({ request }) {
  const { id } = useParams()
  const resource = useResource(request, `/users/${id}`)
  const [confirmation, setConfirmation] = useState(false)
  const [message, setMessage] = useState('')

  async function updateStatus(status) {
    await request(`/users/${id}`, { method: 'PATCH', body: { status } })
    setConfirmation(false)
    setMessage(status === 'active' ? 'Account activated.' : 'Account suspended.')
    resource.reload()
  }

  return <>
    <Link className="back-link" to="/users">← Users</Link>
    {message && <p className="notice" role="status">{message}</p>}
    <LoadState resource={resource} label="Loading user…">
      {({ user }) => {
        const suspending = user.status === 'active'
        const action = suspending ? 'Suspend account' : 'Activate account'
        return <>
          <div className="page-heading split-heading">
            <div><h1>{user.name}</h1><p className="muted">@{user.username}</p></div>
            {user.role === 'user' && <button className={suspending ? 'danger-outline' : 'primary'} onClick={() => setConfirmation(true)}>{action}</button>}
          </div>
          <section className="panel detail-panel">
            <h2>Account details</h2>
            <dl className="details">
              <div><dt>Email</dt><dd>{user.email}</dd></div>
              <div><dt>Role</dt><dd><Status value={user.role} /></dd></div>
              <div><dt>Status</dt><dd><Status value={user.status} /></dd></div>
              <div><dt>Joined</dt><dd>{formatDate(user.created_at)}</dd></div>
            </dl>
          </section>
          <div className="two-panels">
            <UserProjects title="Projects led" projects={user.created_projects} />
            <UserProjects title="Project memberships" projects={user.projects} />
          </div>
          {confirmation && <ConfirmAction title={action} action={action} danger={suspending}
            onCancel={() => setConfirmation(false)}
            onConfirm={() => updateStatus(suspending ? 'suspended' : 'active')}>
            {suspending ? `${user.name} will lose access to authenticated TeamFlow features.` : `${user.name} will be able to sign in again.`}
          </ConfirmAction>}
        </>
      }}
    </LoadState>
  </>
}

function UserProjects({ title, projects }) {
  return <section className="panel">
    <h2>{title}</h2>
    {projects.length ? <Table headings={['Project', 'Status']}>
      {projects.map((project) => <tr key={project.id}><td><Link to={`/projects/${project.id}`}>{project.name}</Link></td><td><Status value={project.status} /></td></tr>)}
    </Table> : <Empty>No projects to show.</Empty>}
  </section>
}
