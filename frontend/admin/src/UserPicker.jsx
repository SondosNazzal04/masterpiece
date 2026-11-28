import { useState } from 'react'
import { listPath, useResource } from './resources'

export default function UserPicker({ request, label, selected, onSelect, exclude = [], required = false, emptyLabel = 'Select a user' }) {
  const [search, setSearch] = useState('')
  const resource = useResource(request, listPath('/users', { search }, 1))
  const options = (resource.data?.data ?? []).filter((user) => !exclude.includes(user.id) && user.id !== selected?.id)

  return <div className="picker">
    <label>Find {label.toLowerCase()}<input type="search" placeholder="Name, username, or email" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
    <label>{label}
      <select required={required} value={selected?.id ?? ''} onChange={(event) => onSelect(options.find((user) => user.id === Number(event.target.value)) ?? null)}>
        <option value="">{resource.data ? emptyLabel : 'Loading users…'}</option>
        {selected && <option value={selected.id}>{selected.name} (@{selected.username})</option>}
        {options.map((user) => <option key={user.id} value={user.id}>{user.name} (@{user.username})</option>)}
      </select>
    </label>
    {resource.error && <p className="alert" role="alert">Unable to load users. <button type="button" onClick={resource.reload}>Try again</button></p>}
    {resource.data && !selected && options.length === 0 && <p className="muted">No eligible users in these results.</p>}
  </div>
}
