import { useEffect, useState } from 'react'

export default function TaskSuggestions({ project, members, request, onTaskApproved }) {
  const [suggestions, setSuggestions] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState('')
  const [attempt, setAttempt] = useState(0)
  const endpoint = '/projects/' + project.id

  useEffect(() => {
    let live = true
    request(endpoint).then(
      (data) => { if (live) setSuggestions(data.suggestions) },
      (failure) => { if (live) setError(failure.message) },
    )
    return () => { live = false }
  }, [request, endpoint, attempt])

  async function act(action, operation) {
    setError('')
    setNotice('')
    setPending(action)
    try {
      await operation()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending('')
    }
  }

  function generate() {
    act('generate', async () => {
      const data = await request(endpoint + '/task-suggestions', { method: 'POST' })
      setNotice(data.suggestions.length > suggestions.length
        ? 'New task suggestions are ready to review.'
        : 'Ollama returned no new task suggestions.')
      setSuggestions(data.suggestions)
    })
  }

  function review(event, suggestion) {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget, event.nativeEvent.submitter))
    act('review', async () => {
      const data = await request(endpoint + '/task-suggestions/' + suggestion.id, { method: 'PATCH', body })
      setSuggestions((items) => items.map((item) => item.id === suggestion.id ? data.suggestion : item))
      if (data.task) onTaskApproved(data.task)
      setNotice(body.decision === 'approve'
        ? (data.task ? 'Task added to the Board.' : 'Suggestion already approved.')
        : 'Task suggestion declined.')
    })
  }

  const pendingSuggestions = suggestions?.filter((item) => item.status === 'pending') ?? []
  const reviewedSuggestions = suggestions?.filter((item) => item.status !== 'pending') ?? []

  return (
    <details className="task-suggestions">
      <summary>AI task suggestions{pendingSuggestions.length > 0 && (
        <span className="suggestion-count">{pendingSuggestions.length} to review</span>
      )}</summary>
      <div className="task-suggestion-body">
        {project.description?.trim()
          ? <p>Generate drafts from the project description, then choose which tasks to add.</p>
          : <p>This project needs a description to generate suggestions.</p>}
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {suggestions ? (
          <button disabled={Boolean(pending) || !project.description?.trim()} onClick={generate}>
            {pending === 'generate' ? 'Generating suggestions…' : 'Suggest tasks'}
          </button>
        ) : error
          ? <button onClick={() => { setError(''); setAttempt(attempt + 1) }}>Retry suggestions</button>
          : <p role="status">Loading suggestions…</p>}
        {pendingSuggestions.map((item) => (
          <article className="suggestion-card" key={item.id}>
            <h3>{item.title}</h3>
            <p>{item.description}</p>
            <form onSubmit={(event) => review(event, item)}>
              <label>Assignee
                <select name="assignee_id" defaultValue="" required>
                  <option value="" disabled>Choose a project member</option>
                  {members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                </select>
              </label>
              <div className="suggestion-actions">
                <button name="decision" value="approve" disabled={Boolean(pending)}>Approve and add to Board</button>
                <button name="decision" value="decline" className="suggestion-secondary"
                  formNoValidate disabled={Boolean(pending)}>Decline suggestion</button>
              </div>
            </form>
          </article>
        ))}
        {reviewedSuggestions.length > 0 && (
          <details className="reviewed-suggestions">
            <summary>Reviewed suggestions ({reviewedSuggestions.length})</summary>
            <ul>
              {reviewedSuggestions.map((item) => (
                <li key={item.id}>{item.title} · {item.status === 'approved' ? 'Approved' : 'Declined'}</li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </details>
  )
}
