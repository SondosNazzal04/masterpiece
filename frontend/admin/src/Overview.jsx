import { LoadState, Status, Table } from './workspace'
import { formatDate, useResource } from './resources'

const number = new Intl.NumberFormat()

export default function Overview({ request }) {
  const overview = useResource(request, '/overview')

  return (
    <>
      <div className="page-hero">
        <h1>Overview</h1>
        <p>Track student teams, project delivery, and the work that needs attention.</p>
      </div>
      <LoadState resource={overview} label="Loading overview…">
        {({ stats, recent_users: users, recent_projects: projects }) => (
          <>
            <section className="metrics" aria-label="Dashboard statistics">
              <Metric label="Total users" value={number.format(stats.total_users)} hint={`${number.format(stats.active_users)} active`} />
              <Metric label="Projects" value={number.format(stats.total_projects)} />
              <Metric label="Total tasks" value={number.format(stats.total_tasks)} hint={`${number.format(stats.completed_tasks)} completed`} />
              <Metric label="Completion rate" value={stats.completion_rate === null ? '—' : `${stats.completion_rate}%`} hint={stats.total_tasks === 0 ? 'No tasks yet' : 'Completed tasks'} />
              <Metric label="Overdue tasks" value={number.format(stats.overdue_tasks)} attention={stats.overdue_tasks > 0} />
              <Metric label="Open blockers" value={number.format(stats.open_blockers)} attention={stats.open_blockers > 0} />
            </section>
            <div className="two-panels">
              <section className="panel">
                <h2>Recent users</h2>
                {users.length ? <Table headings={['User', 'Status', 'Joined']}>
                  {users.map((user) => <tr key={user.id}>
                    <td><Link to={`/users/${user.id}`}>{user.name}</Link><small>{user.email}</small></td>
                    <td><Status value={user.status} /></td><td>{formatDate(user.created_at)}</td>
                  </tr>)}
                </Table> : <p className="muted">No users to show.</p>}
              </section>
              <section className="panel">
                <h2>Recent projects</h2>
                {projects.length ? <Table headings={['Project', 'Status', 'Created']}>
                  {projects.map((project) => <tr key={project.id}>
                    <td><Link to={`/projects/${project.id}`}>{project.name}</Link><small>{project.leader?.name}</small></td>
                    <td><Status value={project.status} /></td><td>{formatDate(project.created_at)}</td>
                  </tr>)}
                </Table> : <p className="muted">No projects yet.</p>}
              </section>
            </div>
          </>
        )}
      </LoadState>
    </>
  )
}

function Metric({ label, value, hint, attention }) {
  return <div className={`metric${attention ? ' metric-attention' : ''}`}>
    <p>{label}</p><strong>{value}</strong>{hint && <small>{hint}</small>}
  </div>
}
import { Link } from 'react-router-dom'
