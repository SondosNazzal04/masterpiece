import { useEffect, useState } from 'react'

export default function TaskSuggestions({ project, members, request, onTaskApproved, onBusy, onDirty }) {
  const [suggestions, setSuggestions] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [checked, setChecked] = useState({})
  const [drafts, setDrafts] = useState({})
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
    onBusy(true)
    try {
      await operation()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending('')
      onBusy(false)
    }
  }

  function generate() {
    act('generate', async () => {
      const data = await request(endpoint + '/task-suggestions', { method: 'POST' })
      setNotice(data.suggestions.length > suggestions.length
        ? 'Suggestions ready.'
        : 'No new suggestions.')
      setSuggestions(data.suggestions)
    })
  }

  function edit(item, field, value) {
    setDrafts((previous) => ({
      ...previous, [item.id]: { ...previous[item.id], [field]: value },
    }))
  }

  function addSelected() {
    const selected = pendingSuggestions.filter((item) => checked[item.id])
    for (const item of selected) {
      const editor = document.getElementById('suggestion-editor-' + item.id)
      const invalid = editor.querySelector(':invalid')
      if (invalid) {
        editor.showPopover()
        invalid.focus()
        invalid.reportValidity()
        return
      }
    }
    act('add', async () => {
      for (const item of selected) {
        const body = { decision: 'approve', title: item.title, description: item.description, ...drafts[item.id] }
        const data = await request(endpoint + '/task-suggestions/' + item.id, { method: 'PATCH', body })
        setSuggestions((items) => items.map((draft) => draft.id === item.id ? data.suggestion : draft))
        if (data.task) onTaskApproved(data.task)
      }
      setNotice('Selected tasks added.')
    })
  }

  const pendingSuggestions = suggestions?.filter((item) => item.status === 'pending') ?? []
  const dirty = pendingSuggestions.some((item) => checked[item.id] ||
    Object.entries(drafts[item.id] ?? {}).some(([field, value]) => value !== (item[field] ?? '')))
  useEffect(() => { onDirty(dirty) }, [dirty, onDirty])
  const reviewedSuggestions = suggestions?.filter((item) => item.status !== 'pending') ?? []

  return (
    <div className="task-suggestion-body">
        {!project.description?.trim() && <p>Add a project description to generate suggestions.</p>}
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {suggestions ? (
          <button disabled={Boolean(pending) || !project.description?.trim()} onClick={generate}>
            {pending === 'generate' ? 'Generating suggestions…' : 'Suggest tasks'}
          </button>
        ) : error
          ? <button onClick={() => { setError(''); setAttempt(attempt + 1) }}>Retry suggestions</button>
          : <p role="status">Loading suggestions…</p>}
        {pendingSuggestions.length > 0 && <div className="suggestion-list">
          {pendingSuggestions.map((item) => {
            const draft = drafts[item.id] ?? {}
            const editorId = 'suggestion-editor-' + item.id
            return <fieldset className="suggestion-card" key={item.id} disabled={Boolean(pending)}>
              <label className="suggestion-choice">
                <input type="checkbox" checked={Boolean(checked[item.id])}
                  onChange={(event) => setChecked({ ...checked, [item.id]: event.target.checked })} />
                {draft.title || item.title}
              </label>
              <button type="button" className="suggestion-secondary" popoverTarget={editorId}
                aria-label={'Edit details for ' + item.title}>Details</button>
              <div id={editorId} popover="auto" className="suggestion-editor" aria-label="Suggestion details">
                <label>Title<input value={draft.title ?? item.title} required maxLength={200}
                  onChange={(event) => edit(item, 'title', event.target.value)} /></label>
                <label>Description<textarea value={draft.description ?? item.description ?? ''} maxLength={10000}
                  onChange={(event) => edit(item, 'description', event.target.value)} /></label>
                <label>Assignee<select value={draft.assignee_id ?? ''} required
                  onChange={(event) => edit(item, 'assignee_id', event.target.value)}>
                  <option value="" disabled>Choose a teammate</option>
                  {members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                </select></label>
                <button type="button" popoverTarget={editorId} popoverTargetAction="hide">Done</button>
              </div>
            </fieldset>
          })}
          <button onClick={addSelected} disabled={Boolean(pending) || !pendingSuggestions.some((item) => checked[item.id])}>
            {pending === 'add' ? 'Adding…' : 'Add selected'}
          </button>
        </div>}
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
  )
}
