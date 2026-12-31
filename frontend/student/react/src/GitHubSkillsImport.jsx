import { useState } from 'react'

async function github(path) {
  const response = await fetch('https://api.github.com' + path, {
    credentials: 'omit', headers: { Accept: 'application/vnd.github+json' },
  })
  if (response.status === 404) throw new Error('GitHub could not find that account or repository.')
  if ([403, 429].includes(response.status)) throw new Error('GitHub is limiting requests. Try again later or enter skills manually.')
  if (!response.ok) throw new Error('GitHub is unavailable. Try again later.')
  return response.json()
}

export default function GitHubSkillsImport({ onAdd, onClose }) {
  const [url, setUrl] = useState('')
  const [owner, setOwner] = useState('')
  const [repos, setRepos] = useState([])
  const [nextPage, setNextPage] = useState(null)
  const [selected, setSelected] = useState([])
  const [review, setReview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(action) {
    setBusy(true)
    setError('')
    try { await action() } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }

  async function load(account, page) {
    const batch = await github('/users/' + account + '/repos?type=owner&sort=full_name&per_page=50&page=' + page)
    setRepos(previous => page === 1 ? batch : [...previous, ...batch])
    setNextPage(batch.length === 50 ? page + 1 : null)
    setOwner(account)
  }

  function search(event) {
    event.preventDefault()
    const match = /^https?:\/\/(?:www\.)?github\.com\/([a-z\d-]{1,39})\/?$/i.exec(url.trim())
    if (!match) { setError('Enter a GitHub profile URL such as https://github.com/octocat.'); return }
    run(() => load(match[1], 1))
  }

  function toggle(items, value) {
    return items.includes(value) ? items.filter(item => item !== value) : [...items, value]
  }

  async function preview() {
    const languages = new Set()
    for (const repo of selected) {
      const data = await github('/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo.name) + '/languages')
      Object.keys(data).forEach(language => languages.add(language))
    }
    setReview({ languages: [...languages].sort(), skills: [], projects: [...selected] })
  }

  return <section className="project-panel skills-import">
    <h2>Import from GitHub</h2>
    <fieldset disabled={busy}>
      {!owner ? <form onSubmit={search}>
        <label>Public GitHub profile URL<input type="url" required value={url} placeholder="https://github.com/octocat"
          onChange={event => setUrl(event.target.value)} /></label>
        <button>Find repositories</button>
      </form> : !review ? <>
        <h3>Choose repositories from {owner}</h3>
        {!repos.length && <p>This account has no public repositories.</p>}
        {repos.map(repo => <label className="skills-choice" key={repo.id}>
          <input type="checkbox" checked={selected.includes(repo)} onChange={() => setSelected(toggle(selected, repo))} />{repo.name}
        </label>)}
        {nextPage && <button className="project-secondary" onClick={() => run(() => load(owner, nextPage))}>Load more repositories</button>}
        <button disabled={!selected.length} onClick={() => run(preview)}>Review languages and projects</button>
      </> : <>
        <h3>Languages to add as skills</h3>
        {!review.languages.length && <p>GitHub reported no languages for these repositories.</p>}
        {review.languages.map(skill => <label className="skills-choice" key={skill}>
          <input type="checkbox" checked={review.skills.includes(skill)}
            onChange={() => setReview({ ...review, skills: toggle(review.skills, skill) })} />{skill}
        </label>)}
        <h3>Projects to showcase</h3>
        {selected.map(repo => <label className="skills-choice" key={repo.id}>
          <input type="checkbox" checked={review.projects.includes(repo)}
            onChange={() => setReview({ ...review, projects: toggle(review.projects, repo) })} />{repo.name}
        </label>)}
        <div className="project-actions"><button disabled={!review.skills.length && !review.projects.length}
          onClick={() => onAdd(review.skills, review.projects.map(repo => ({
            name: repo.name, url: repo.html_url, contribution: '',
          })))}>Add to profile draft</button>
          <button className="project-secondary" onClick={() => setReview(null)}>Back to repositories</button></div>
      </>}
      <button className="project-secondary" onClick={onClose}>Cancel import</button>
    </fieldset>
    {busy && <p role="status">Loading from GitHub…</p>}
    {error && <p role="alert">{error}</p>}
  </section>
}
