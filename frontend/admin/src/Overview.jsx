import { Link } from 'react-router-dom'
import { adminFeatures } from './admin-features'
import { LoadState, Status, Table } from './workspace'
import { formatDate, useResource } from './resources'

const number = new Intl.NumberFormat()
const dayName = new Intl.DateTimeFormat(undefined, { weekday: 'short' })

export default function Overview({ request }) {
  const overview = useResource(request, '/overview')

  return <>
    <header className="page-heading platform-heading overview-banner">
      <div>
        <h1>Platform overview</h1>
        <p>Track adoption, project delivery, and work that needs attention across TeamFlow.</p>
      </div>
      <Link className="button overview-action" to="/reports">Open project health <span aria-hidden="true">↗</span></Link>
    </header>
    <LoadState resource={overview} label="Loading platform overview…">
      {({ stats, activity, plans, recent_users: users, recent_projects: projects }) => <>
        <section className="metrics platform-metrics" aria-label="Platform statistics">
          <Metric label="Registered users" value={number.format(stats.total_users)} hint={`${stats.active_users} active · ${stats.suspended_users} suspended`} icon="◎" />
          <Metric label="New registrations" value={number.format(stats.new_registrations)} hint="Last 7 days, including today" icon="↗" />
          <Metric label="Projects" value={number.format(stats.total_projects)} hint={`${stats.active_projects} active`} icon="▤" />
          <Metric label="Tasks" value={number.format(stats.total_tasks)} hint={stats.completion_rate === null ? 'No tasks yet' : `${stats.completion_rate}% complete`} icon="✓" />
        </section>
        <div className="overview-grid">
          <ActivityChart activity={activity} />
          <section className="panel attention-panel">
            <h2>Operations</h2>
            <dl className="signal-list">
              <div><dt><Link to="/tasks?attention=overdue">Overdue tasks</Link></dt><dd className={stats.overdue_tasks ? 'signal-warn' : ''}>{stats.overdue_tasks}</dd></div>
              {adminFeatures.blockers && <div><dt><Link to="/tasks?attention=blocked">Open blockers</Link></dt><dd className={stats.open_blockers ? 'signal-warn' : ''}>{stats.open_blockers}</dd></div>}
              <div><dt><Link to="/projects?github=linked">Projects with GitHub</Link></dt><dd>{stats.github_projects}</dd></div>
              {adminFeatures.subscriptions && <>
                <div><dt><Link to="/subscriptions">Premium access</Link></dt><dd>{plans.premium_users}</dd></div>
                <div><dt><Link to="/users?plan=free">Free accounts</Link></dt><dd>{plans.free_users}</dd></div>
              </>}
              {adminFeatures.moderation && <div><dt><Link to="/moderation">Pending reports</Link></dt><dd className={stats.pending_reports ? 'signal-warn' : ''}>{stats.pending_reports}</dd></div>}
            </dl>
          </section>
        </div>
        <div className="two-panels">
          <section className="panel overview-table">
            <div className="section-heading"><h2>Recent registrations</h2><Link to="/users">All users →</Link></div>
            {users.length ? <Table headings={['User', 'Status', 'Joined']}>
              {users.map((user) => <tr key={user.id}>
                <td><Link to={`/users/${user.id}`}>{user.name}</Link><small>@{user.username}</small></td>
                <td><Status value={user.status} /></td><td>{formatDate(user.created_at)}</td>
              </tr>)}
            </Table> : <p className="muted">No registrations yet.</p>}
          </section>
          <section className="panel overview-table">
            <div className="section-heading"><h2>Recent projects</h2><Link to="/projects">All projects →</Link></div>
            {projects.length ? <Table headings={['Project', 'Status', 'Created']}>
              {projects.map((project) => <tr key={project.id}>
                <td><Link to={`/projects/${project.id}`}>{project.name}</Link><small>{project.leader?.name}</small></td>
                <td><Status value={project.status} /></td><td>{formatDate(project.created_at)}</td>
              </tr>)}
            </Table> : <p className="muted">No projects yet.</p>}
          </section>
        </div>
      </>}
    </LoadState>
  </>
}

function Metric({ label, value, hint, icon }) {
  return <div className="metric platform-metric">
    <div><p>{label}</p><span aria-hidden="true">{icon}</span></div>
    <strong>{value}</strong><small>{hint}</small>
  </div>
}

function ActivityChart({ activity }) {
  const maxCount = Math.max(1, ...activity.flatMap((entry) => [entry.registrations, entry.projects]))
  const interval = Math.ceil(maxCount / 4)
  const scale = interval * 4
  return <section className="panel chart-panel">
    <div className="section-heading">
      <div><h2>Platform activity</h2><p className="muted">Registrations and projects created over 7 days</p></div>
    </div>
    <div className="chart-legend"><span>Registrations</span><span>Projects created</span></div>
    <div className="activity-chart-frame">
      <div className="chart-axis" aria-hidden="true">
        {[4, 3, 2, 1, 0].map((tick) => <span key={tick}>{tick * interval}</span>)}
      </div>
      <div className="activity-chart">
        {activity.map(({ date, registrations, projects }) => {
          const title = `${formatDate(date)} · ${registrations} registrations · ${projects} projects created`
          return <div className="chart-day" key={date} title={title} role="img" aria-label={title}>
            <div className="chart-bars" aria-hidden="true">
              <i className="registration-bar" style={{ height: `${registrations / scale * 100}%` }} />
              <i className="project-bar" style={{ height: `${projects / scale * 100}%` }} />
            </div>
            <small aria-hidden="true">{dayName.format(new Date(`${date}T12:00:00`))}</small>
          </div>
        })}
      </div>
    </div>
    {activity.every((day) => !day.registrations && !day.projects) && <p className="muted chart-empty">No registrations or project starts in this period.</p>}
  </section>
}
