import PageSkeleton from '../../../PageSkeleton'
import { useEffect, useState } from 'react'

export default function TaskSuggestions({ project, members, request, onTaskApproved, onBusy, onDirty }) {
  const [suggestions, setSuggestions] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [checked, setChecked] = useState({})
  const [drafts, setDrafts] = useState({})
  const [openEditor, setOpenEditor] = useState(null)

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
    const missingTitle = selected.find((item) => !(drafts[item.id]?.title ?? item.title).trim())
    if (missingTitle) {
      setOpenEditor(missingTitle.id)
      setError('Enter a title for the selected suggestion.')
      return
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
  const selectedCount = pendingSuggestions.filter((item) => checked[item.id]).length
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
          : <PageSkeleton heading={false} section label="Loading suggestions" />}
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
              <button type="button" className="suggestion-secondary" aria-controls={editorId} aria-expanded={openEditor === item.id}
                onClick={() => setOpenEditor(openEditor === item.id ? null : item.id)}>
                {openEditor === item.id ? 'Hide details' : 'Edit details'}
              </button>
              {(checked[item.id] || openEditor === item.id || draft.assignee_id) && <label className="suggestion-assignee">
                <span>Assignee</span>
                <select value={draft.assignee_id ?? ''} onChange={(event) => edit(item, 'assignee_id', event.target.value)}>
                  <option value="">Assign later</option>
                  {members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                </select>
              </label>}
              <div id={editorId} hidden={openEditor !== item.id} className="suggestion-fields">
                <label>Title<input value={draft.title ?? item.title} maxLength={200}
                  onChange={(event) => edit(item, 'title', event.target.value)} /></label>
                <label>Description<textarea value={draft.description ?? item.description ?? ''} maxLength={10000}
                  onChange={(event) => edit(item, 'description', event.target.value)} /></label>
              </div>
            </fieldset>
          })}
          <button onClick={addSelected} disabled={Boolean(pending) || !selectedCount}>
            {pending === 'add' ? 'Adding…' : selectedCount ? 'Add ' + selectedCount + (selectedCount === 1 ? ' task' : ' tasks') : 'Add selected'}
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
