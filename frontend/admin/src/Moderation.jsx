import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { formatDate, listPath, useResource } from './resources'
import { ConfirmAction, Empty, LoadState, Pagination, Status, Table } from './workspace'

const actions = { dismiss: 'Dismiss report', redact: 'Remove reported text', warn: 'Issue an account warning', suspend: 'Suspend account' }

export function ModerationList({ request }) {
  const [filters, setFilters] = useState({ status: 'pending', target_type: '' })
  const [page, setPage] = useState(1)
  const reports = useResource(request, listPath('/moderation', filters, page))
  function filter(event) {
    setFilters({ ...filters, [event.target.name]: event.target.value })
    setPage(1)
  }

  return <>
    <div className="page-heading"><h1>Moderation</h1><p className="muted">Review content reports and document each decision.</p></div>
    <section className="panel">
      <div className="filters">
        <label>Report status<select name="status" value={filters.status} onChange={filter}>
          <option value="">All reports</option><option value="pending">Pending</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option>
        </select></label>
        <label>Content type<select name="target_type" value={filters.target_type} onChange={filter}>
          <option value="">All content</option><option value="project">Project</option><option value="task">Task</option><option value="user">Profile</option>
        </select></label>
      </div>
      <LoadState resource={reports} label="Loading moderation reports…">
        {(result) => <>
          {result.data.length ? <Table headings={['Case', 'Content', 'Reported by', 'Status', 'Received']}>
            {result.data.map((report) => <tr key={report.id}>
              <td><Link to={`/moderation/${report.id}`}>#{report.id}</Link></td>
              <td>{report.target_type} · {report.field}<small>{report.snapshot.slice(0, 100)}</small></td>
              <td>{report.reporter?.name ?? 'Unavailable'}</td>
              <td><Status value={report.status} /></td><td>{formatDate(report.created_at)}</td>
            </tr>)}
          </Table> : <Empty>No reports match these filters.</Empty>}
          <Pagination result={result} setPage={setPage} />
        </>}
      </LoadState>
    </section>
  </>
}

export function ModerationDetail({ request }) {
  const { id } = useParams()
  const resource = useResource(request, `/moderation/${id}`)
  const [decision, setDecision] = useState(null)
  const [message, setMessage] = useState('')

  async function review() {
    await request(`/moderation/${id}`, { method: 'PATCH', body: decision })
    setDecision(null)
    setMessage('Review recorded.')
    resource.reload()
  }

  return <>
    <Link className="back-link" to="/moderation">← Moderation</Link>
    <div className="page-heading"><h1>Report #{id}</h1></div>
    {message && <p className="notice" role="status">{message}</p>}
    <LoadState resource={resource} label="Loading report…">
      {({ report, target_exists: exists, content_changed: changed, current_content: current }) => {
        const canActOnAccount = report.subject?.role === 'user'
        const contentPath = { project: 'projects', task: 'tasks', user: 'users' }[report.target_type]
        return <>
          <div className="two-panels">
            <section className="panel">
              <h2>Reported content</h2>
              <dl className="details">
                <div><dt>Content type</dt><dd>{exists ? <Link to={`/${contentPath}/${report.target_id}`}>{report.target_type} · {report.field}</Link> : 'Content unavailable'}</dd></div>
                <div><dt>Case status</dt><dd><Status value={report.status} /></dd></div>
                <div><dt>Reported by</dt><dd>{report.reporter?.name ?? 'Unavailable'}</dd></div>
                <div><dt>{report.target_type === 'project' ? 'Project lead at time of report' : 'Account associated with the content'}</dt>
                  <dd>{report.subject ? <Link to={`/users/${report.subject.id}`}>{report.subject.name}</Link> : 'Author not recorded'}</dd></div>
              </dl>
              <p className="description"><strong>Reported text</strong>{'\n'}{report.snapshot}</p>
              {changed && <p className="description"><strong>Current text</strong>{'\n'}{current || '(empty)'}</p>}
            </section>
            <section className="panel"><h2>Report reason</h2><p className="description">{report.reason}</p></section>
          </div>
          <section className="panel detail-gap">
            <h2>Review decision</h2>
            {report.status === 'pending' ? <form className="form-stack" onSubmit={(event) => {
              event.preventDefault()
              setDecision(Object.fromEntries(new FormData(event.currentTarget)))
            }}>
              <label>Action<select name="action" defaultValue="dismiss">
                <option value="dismiss">{actions.dismiss}</option>
                {exists && !changed && report.target_type !== 'user' && <option value="redact">{actions.redact}</option>}
                {canActOnAccount && <><option value="warn">{actions.warn}</option><option value="suspend">{actions.suspend}</option></>}
              </select></label>
              <label>Reason for decision<textarea name="note" required maxLength={1000} rows={3} /></label>
              <p className="muted">For a warning, this note is visible to the affected account through the warnings API.</p>
              <div><button className="primary">Review action</button></div>
            </form> : <dl className="details">
              <div><dt>Decision</dt><dd>{actions[report.action]}</dd></div>
              <div><dt>Reviewed by</dt><dd>{report.reviewer?.name ?? 'Unavailable'}</dd></div>
              <div><dt>Reviewed</dt><dd>{formatDate(report.reviewed_at)}</dd></div>
              <div><dt>Review note</dt><dd>{report.review_note}</dd></div>
            </dl>}
          </section>
          {decision && <ConfirmAction title={actions[decision.action]} action="Record decision" danger={['redact', 'suspend'].includes(decision.action)}
            onCancel={() => setDecision(null)} onConfirm={review}>
            {decision.action === 'redact' ? 'This removes the reported text from the project or task. The report retains a review copy.' :
              decision.action === 'suspend' ? 'This suspends the associated account and blocks its existing sessions.' : 'This records the decision and closes the review.'}
          </ConfirmAction>}
        </>
      }}
    </LoadState>
  </>
}
