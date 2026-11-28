import { useState } from 'react'
import { listPath, useResource } from './resources'

export default function ProjectPicker({ request, selected, onSelect, required = false, emptyLabel = 'All projects' }) {
  const [search, setSearch] = useState('')
  const resource = useResource(request, listPath('/projects', { search }, 1))
  const options = (resource.data?.data ?? []).filter((project) => project.id !== selected?.id)

  return <div className="picker">
    <label>Find project<input type="search" placeholder="Project name" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
    <label>Project
      <select required={required} value={selected?.id ?? ''} onChange={(event) => onSelect(options.find((project) => project.id === Number(event.target.value)) ?? null)}>
        <option value="">{required ? 'Select a project' : emptyLabel}</option>
        {selected && <option value={selected.id}>{selected.name}</option>}
        {options.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
      </select>
    </label>
    {resource.error && <p className="alert" role="alert">Unable to load projects. <button type="button" onClick={resource.reload}>Try again</button></p>}
    {!resource.error && !resource.data && <p className="muted" role="status">Loading projects…</p>}
    {resource.data && !selected && !options.length && <p className="muted">No projects match.</p>}
  </div>
}
