import PageSkeleton from '../../PageSkeleton'

export function LoadState({ resource, children, label = 'Loading…' }) {
  if (resource.error) {
    return <div className="alert" role="alert">
      <p>{resource.error.message}</p>
      <button onClick={resource.reload}>Try again</button>
    </div>
  }
  return resource.data === undefined ? <PageSkeleton heading={false} label={label} /> : children(resource.data)
}

export function Status({ value }) {
  const label = { todo: 'To do', progress: 'In progress', review: 'In review' }[value]
    ?? (value ? value[0].toUpperCase() + value.slice(1) : 'Unknown')
  return <span className={`status status-${value}`}>{label}</span>
}

export function Table({ headings, children }) {
  return <div className="table-scroll"><table>
    <thead><tr>{headings.map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
    <tbody>{children}</tbody>
  </table></div>
}
import { useEffect, useId, useRef, useState } from 'react'


export function Empty({ children }) {
  return <p className="empty">{children}</p>
}

export function FormErrors({ error }) {
  if (!error) return null
  const messages = Object.values(error.fields ?? {}).flat()
  if (messages.length <= 1) return <p className="alert" role="alert">{messages[0] ?? error.message}</p>
  return <div className="alert" role="alert"><ul>{messages.map((message) => <li key={message}>{message}</li>)}</ul></div>
}

export function Progress({ finished, total, emptyLabel = 'No tasks' }) {
  if (!total) return <span className="muted">{emptyLabel}</span>
  return <div className="progress">
    <progress aria-label="Task completion" max={total} value={finished} />
    <span>{finished} of {total}</span>
  </div>
}

export function Pagination({ result, setPage }) {
  if (result.last_page < 2 && result.current_page === 1) return null
  return <div className="pagination">
    <span>{result.from ?? 0}–{result.to ?? 0} of {result.total}</span>
    <div className="actions">
      <button disabled={result.current_page <= 1} onClick={() => setPage(result.current_page - 1)}>Previous</button>
      <button disabled={result.current_page >= result.last_page} onClick={() => setPage(result.current_page + 1)}>Next</button>
    </div>
  </div>
}

export function ConfirmAction({ title, action, danger, children, onCancel, onConfirm }) {
  const ref = useRef(null)
  const titleId = useId()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  async function confirm() {
    setPending(true)
    setError('')
    try {
      await onConfirm()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  return <dialog ref={ref} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); if (!pending) onCancel() }}>
    <h2 id={titleId}>{title}</h2>
    <p>{children}</p>
    {error && <p role="alert" className="alert">{error}</p>}
    <div className="actions">
      <button autoFocus disabled={pending} onClick={onCancel}>Cancel</button>
      <button className={danger ? 'danger' : 'primary'} disabled={pending} onClick={confirm}>{pending ? 'Working…' : action}</button>
    </div>
  </dialog>
}
