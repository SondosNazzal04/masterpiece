import { useEffect, useState } from 'react'
import GitHubSkillsImport from './GitHubSkillsImport'
import './skills-profile.css'

function mergeSkills(existing, additions) {
  const result = [...existing]
  const known = new Set(existing.map(skill => skill.toLowerCase()))
  for (const value of additions) {
    const skill = value.trim()
    if (skill && !known.has(skill.toLowerCase())) {
      known.add(skill.toLowerCase())
      result.push(skill)
    }
  }
  return result
}

export default function SkillsProfile({ memberId, user, project, request }) {
  const own = memberId === String(user.id)
  const [profile, setProfile] = useState(null)
  const [skill, setSkill] = useState('')
  const [importing, setImporting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    request('/users/' + encodeURIComponent(memberId) + '/skills-profile').then(
      data => { if (current) setProfile(data) },
      failure => { if (current) setError(failure.status === 404 ? 'This profile is unavailable.' : failure.message) },
    )
    return () => { current = false }
  }, [request, memberId, attempt])

  function edit(changes) {
    setProfile(previous => ({ ...previous, ...changes }))
    setNotice('Unsaved changes')
    setError('')
  }

  function editProject(index, field, value) {
    edit({ projects: profile.projects.map((item, i) => i === index ? { ...item, [field]: value } : item) })
  }

  function addImport(skills, projects) {
    const urls = new Set(profile.projects.map(item => item.url?.toLowerCase()))
    edit({ skills: mergeSkills(profile.skills, skills),
      projects: [...profile.projects, ...projects.filter(item => !urls.has(item.url.toLowerCase()))] })
    setImporting(false)
  }

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const data = await request('/user/skills-profile', { method: 'PUT', body: {
        skills: mergeSkills(profile.skills, [skill]), projects: profile.projects,
      } })
      setProfile(data)
      setSkill('')
      setNotice('Skills profile saved.')
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }

  return <div className="skills-page">
    {project && <a href={'/projects?project=' + project.id}>Back to project members</a>}
    <header><h1>{own || !profile ? 'Skills Profile' : profile.name + '’s Skills Profile'}</h1>
      {own && <p>Show your teammates what you can help with. Add skills yourself or import languages and projects from your GitHub profile. You choose what your teammates see.</p>}
    </header>
    {error && <p role="alert">{error}</p>}
    {!profile ? error ? <button onClick={() => { setError(''); setAttempt(attempt + 1) }}>Retry</button>
      : <p role="status">Loading skills profile…</p> : <>
      {own && !importing && <button disabled={busy} className="project-secondary" onClick={() => setImporting(true)}>Import from GitHub</button>}
      {own && importing && <GitHubSkillsImport onAdd={addImport} onClose={() => setImporting(false)} />}
      <form onSubmit={save}>
        <fieldset disabled={busy}>
          <section className="project-panel"><h2>{own ? 'My skills' : 'Skills'}</h2>
            {!profile.skills.length && <p>No skills added yet.</p>}
            <ul className="skills-tags">{profile.skills.map(item => <li key={item}>{item}
              {own && <button type="button" aria-label={'Remove ' + item}
                onClick={() => edit({ skills: profile.skills.filter(value => value !== item) })}>×</button>}
            </li>)}</ul>
            {own && <label>Skill<div className="skill-entry"><input value={skill} maxLength={80} placeholder="e.g. Laravel"
              onChange={event => { setSkill(event.target.value); setNotice('Unsaved changes') }}
              onKeyDown={event => { if (event.key === 'Enter') {
                event.preventDefault(); edit({ skills: mergeSkills(profile.skills, [skill]) }); setSkill('')
              } }} />
              <button type="button" disabled={!skill.trim()}
                onClick={() => { edit({ skills: mergeSkills(profile.skills, [skill]) }); setSkill('') }}>Add skill</button>
            </div></label>}
          </section>
          <section className="project-panel"><h2>{own ? 'My projects' : 'Projects'}</h2>
            {!profile.projects.length && <p>No projects added yet.</p>}
            {profile.projects.map((item, index) => <article className="skills-project" key={index}>
              {own ? <>
                <label>Project name<input required maxLength={150} value={item.name}
                  onChange={event => editProject(index, 'name', event.target.value)} /></label>
                <label>Project link (optional)<input type="url" maxLength={2048} value={item.url ?? ''}
                  onChange={event => editProject(index, 'url', event.target.value)} /></label>
                <label>What did you contribute? (optional)<textarea maxLength={1500} value={item.contribution ?? ''}
                  onChange={event => editProject(index, 'contribution', event.target.value)} /></label>
                <button className="project-secondary" type="button"
                  onClick={() => edit({ projects: profile.projects.filter((_, i) => i !== index) })}>Remove project</button>
              </> : <><h3>{item.url ? <a href={item.url} target="_blank" rel="noreferrer">{item.name}</a> : item.name}</h3>
                {item.contribution && <p>{item.contribution}</p>}</>}
            </article>)}
            {own && <button className="project-secondary" type="button"
              onClick={() => edit({ projects: [...profile.projects, { name: '', url: '', contribution: '' }] })}>Add project</button>}
          </section>
          {own && <div className="project-actions"><button disabled={importing}>{busy ? 'Saving…' : 'Save profile'}</button>
            <span role="status">{notice}</span></div>}
        </fieldset>
      </form>
    </>}
  </div>
}
