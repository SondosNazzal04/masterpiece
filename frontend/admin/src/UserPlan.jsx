import { useState } from 'react'
import { formatDate } from './resources'
import { ConfirmAction, FormErrors, Status } from './workspace'

export default function UserPlan({ user, premium, request, onChanged }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(null)
  const [confirming, setConfirming] = useState(false)

  async function grant(event) {
    event.preventDefault()
    const endsOn = new FormData(event.currentTarget).get('ends_on')
    setPending(true)
    setError(null)
    try {
      await request(`/users/${user.id}/premium`, { method: 'POST', body: { ends_on: endsOn || null } })
      onChanged('Premium access granted.')
    } catch (failure) {
      setError(failure)
    } finally {
      setPending(false)
    }
  }

  async function cancel() {
    await request(`/users/${user.id}/premium/cancel`, { method: 'PATCH' })
    onChanged('Premium access ended.')
  }

  return <section className="panel detail-gap">
    <h2>Subscription access</h2>
    <dl className="details">
      <div><dt>Plan</dt><dd><Status value={premium ? 'premium' : 'free'} /></dd></div>
      <div><dt>Access status</dt><dd>{premium ? 'Active grant' : 'Default access'}</dd></div>
      {premium && <><div><dt>Starts</dt><dd>{formatDate(premium.starts_at)}</dd></div><div><dt>Expires</dt><dd>{premium.ends_at ? formatDate(premium.ends_at) : 'No expiry'}</dd></div></>}
    </dl>
    {premium ? <div className="detail-gap">
      <button className="danger-outline" onClick={() => setConfirming(true)}>End Premium access</button>
      {confirming && <ConfirmAction title="End Premium access" action="End Premium access" danger onCancel={() => setConfirming(false)} onConfirm={cancel}>
        {user.name} will return to Free immediately. The grant remains in the subscription history.
      </ConfirmAction>}
    </div> : user.status === 'active' && <form className="inline-form detail-gap" onSubmit={grant}>
      <label>Last day of access (optional)<input type="date" name="ends_on" /></label>
      <button type="submit" disabled={pending}>{pending ? 'Granting…' : 'Grant Premium access'}</button>
    </form>}
    <FormErrors error={error} />
  </section>
}
