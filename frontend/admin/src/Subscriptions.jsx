import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDate, listPath, useResource } from './resources'
import { Empty, LoadState, Pagination, Status, Table } from './workspace'

export default function Subscriptions({ request }) {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const subscriptions = useResource(request, listPath('/subscriptions', { status }, page))
  return <>
    <div className="page-heading"><h1>Subscriptions</h1><p className="muted">Review plan access and its history. Manage grants from a user’s account.</p></div>
    <LoadState resource={subscriptions} label="Loading subscriptions…">
      {({ counts, plans, grants }) => <>
        <div className="two-panels detail-panel">
          {plans.map((plan) => <div className="metric" key={plan.code}>
            <p>{plan.name} accounts</p><strong>{counts[plan.code + '_users']}</strong>
            <small>{plan.code === 'free' ? 'Default access' : 'Administrator-granted access'}</small>
          </div>)}
        </div>
        <p className="billing-notice">Payment processing is pending. Premium grants in TeamFlow represent access.</p>
        <section className="panel detail-gap">
          <div className="section-heading"><h2>Premium access history</h2><Link to="/users">Find a user →</Link></div>
          <div className="filters"><label>Grant status<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
            <option value="">All statuses</option><option value="active">Active</option><option value="expired">Expired</option><option value="cancelled">Cancelled</option>
          </select></label></div>
          {grants.data.length ? <Table headings={['User', 'Plan', 'Status', 'Started', 'Expires', 'Cancelled']}>
            {grants.data.map((grant) => <tr key={grant.id}>
              <td><Link to={`/users/${grant.user.id}`}>{grant.user.name}</Link><small>@{grant.user.username}</small></td>
              <td>{grant.plan.name}</td><td><Status value={grant.status} /></td><td>{formatDate(grant.starts_at)}</td>
              <td>{grant.ends_at ? formatDate(grant.ends_at) : 'No expiry'}</td><td>{formatDate(grant.cancelled_at)}</td>
            </tr>)}
          </Table> : <Empty>No Premium grants match this filter.</Empty>}
          <Pagination result={grants} setPage={setPage} />
        </section>
      </>}
    </LoadState>
  </>
}
