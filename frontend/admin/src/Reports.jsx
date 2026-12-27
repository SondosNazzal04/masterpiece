import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import GitHubCommitReview from '../../GitHubCommitReview'
import { adminFeatures } from './admin-features'
import OllamaPanel from './OllamaPanel'
import ProjectPicker from './ProjectPicker'
import { formatDate, listPath, useResource } from './resources'
import { Empty, LoadState, Pagination, Progress, Table } from './workspace'

const riskLabels = {
  overdue_tasks: 'Overdue tasks',
  open_blockers: 'Open blockers',
  uneven_workload: 'Uneven workload',
}

export default function Reports({ request }) {
  const location = useLocation()
  const [project, setProject] = useState(location.state?.project ?? null)
  const [page, setPage] = useState(1)
  const report = useResource(request, listPath('/reports', {}, page))
  const detail = useResource(request, project ? `/reports/projects/${project.id}` : null)

  return <>
    <div className="page-heading"><h1>Project health</h1><p className="muted">Review deadlines, workload, and recent GitHub commits.</p></div>
    <LoadState resource={report} label="Loading project health…">
      {({ stats, upcoming }) => <>
        <section className="panel detail-panel">
          <h2>All projects</h2><HealthStats stats={stats} />
        </section>
        <section className="panel detail-panel">
          <h2>Deadlines in the next seven days</h2>
          {upcoming.data.length ? <Table headings={['Project', 'Deadline', 'Progress']}>
            {upcoming.data.map((item) => <tr key={item.id}>
              <td><Link to={`/projects/${item.id}`}>{item.name}</Link></td>
              <td>{formatDate(item.deadline)}</td>
              <td><Progress finished={item.completed_tasks_count} total={item.tasks_count} /></td>
            </tr>)}
          </Table> : <Empty>No active projects are due in the next seven days.</Empty>}
          <Pagination result={upcoming} setPage={setPage} />
        </section>
      </>}
    </LoadState>
    <section className="panel">
      <h2>Project breakdown</h2>
      <div className="report-picker">
        <ProjectPicker request={request} selected={project} onSelect={setProject} emptyLabel="Select a project" />
      </div>
      {!project ? <Empty>Select a project to review its open work.</Empty> : (
        <LoadState resource={detail} label="Loading project breakdown…">
          {({ project: item, stats, workload, risks }) => {
            const highest = Math.max(1, ...workload.map((entry) => entry.unfinished))
            const visibleRisks = risks.filter((risk) => adminFeatures.blockers || risk !== 'open_blockers')
            return <div className="report-breakdown">
              <h3>{item.name}</h3>
              <HealthStats stats={stats} />
              <p className={visibleRisks.length ? 'report-risks' : 'muted'}>{visibleRisks.length
                ? `Needs attention — ${visibleRisks.map((risk) => riskLabels[risk]).join(', ')}`
                : 'This project has no active workload or deadline flags.'}</p>
              <h3>Unfinished workload</h3>
              <div className="workload">
                {workload.map((entry) => <div key={entry.user_id ?? 'unassigned'} className="workload-row">
                  <span>{entry.name}</span>
                  <meter min={0} max={highest} value={entry.unfinished} aria-label={`Unfinished tasks for ${entry.name}`} />
                  <strong>{entry.unfinished}</strong>
                </div>)}
              </div>
              <GitHubCommitReview key={`${item.id}:${item.github_url ?? ''}`} project={item} request={request} heading="h3"
                setup={<Link to={`/projects/${item.id}/edit`}>Edit project repository</Link>} />
              {adminFeatures.healthExplanation && <OllamaPanel key={item.id} projectId={item.id} request={request} />}
            </div>
          }}
        </LoadState>
      )}
    </section>
  </>
}

function HealthStats({ stats }) {
  return <dl className="details">
    <div><dt>Completion rate</dt><dd>{stats.completion_rate === null ? 'No tasks' : `${stats.completion_rate}%`}</dd></div>
    <div><dt>Overdue tasks</dt><dd>{stats.overdue_tasks}</dd></div>
    {adminFeatures.blockers && <div><dt>Open blockers</dt><dd>{stats.open_blockers}</dd></div>}
  </dl>
}
