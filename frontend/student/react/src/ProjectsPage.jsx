import PageSkeleton from '../../../PageSkeleton'
import { useEffect, useState } from 'react'
import './projects.css'

function Invitations({ request, onJoin }) {
  const [invitations, setInvitations] = useState(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    request('/project-invitations').then(
      (data) => { if (live) setInvitations(data.invitations) },
      (failure) => { if (live) setError(failure.message) },
    )
    return () => { live = false }
  }, [request, attempt])

  async function reply(id, decision) {
    setError('')
    setPending(true)
    try {
      const { project } = await request('/project-invitations/' + id, { method: 'PATCH', body: { decision } })
      setInvitations((previous) => previous.filter((invitation) => invitation.id !== id))
      if (project) onJoin(project)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="project-panel">
      <h2>Invitations</h2>
      {error && <p role="alert">{error}</p>}
      {!invitations && (error
        ? <button onClick={() => { setError(''); setAttempt(attempt + 1) }}>Retry invitations</button>
        : <PageSkeleton heading={false} section label="Loading invitations" />)}
      {invitations?.length === 0 && <p>No pending invitations.</p>}
      {invitations?.map((invitation) => (
        <article className="project-item" key={invitation.id}>
          <h3>{invitation.project.name}</h3>
          <p>Invited by {invitation.inviter.name}</p>
          {invitation.project.description && <p>{invitation.project.description}</p>}
          <div className="project-actions">
            <button disabled={pending} onClick={() => reply(invitation.id, 'accept')}>Accept</button>
            <button className="project-secondary" disabled={pending}
              onClick={() => reply(invitation.id, 'decline')}>Decline invitation</button>
          </div>
        </article>
      ))}
    </section>
  )
}

function ProjectDetails({ project, user, request }) {
  const endpoint = '/projects/' + project.id
  const isLead = project.created_by === user.id
  const [details, setDetails] = useState(null)
  const [savedTeammates, setSavedTeammates] = useState([])
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    request(endpoint).then(
      (data) => { if (live) setDetails(data) },
      (failure) => { if (live) setError(failure.message) },
    )
    return () => { live = false }
  }, [request, endpoint, attempt])

  useEffect(() => {
    if (!isLead) return
    let live = true
    request('/user/connections').then(
      (data) => { if (live) setSavedTeammates(data.connections) },
      () => { if (live) setSavedTeammates([]) },
    )
    return () => { live = false }
  }, [request, isLead])

  async function invite(event) {
    event.preventDefault()
    const form = event.currentTarget
    const body = Object.fromEntries(new FormData(form))
    setError('')
    setNotice('')
    setPending(true)
    try {
      const data = await request(endpoint + '/invitations', { method: 'POST', body })
      form.reset()
      setNotice(data.message)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  if (!details) {
    return error ? (
      <div>
        <p role="alert">{error}</p>
        <button onClick={() => { setError(''); setAttempt(attempt + 1) }}>Retry project</button>
      </div>
    ) : <PageSkeleton heading={false} section label="Loading project details" />
  }

  const repository = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/i.test(details.project.github_url ?? '')
    ? details.project.github_url
    : null

  return (
    <section className="project-panel">
      <div className="project-heading-row">
        <h2>{project.name}</h2>
        <a href={'/board?project=' + project.id}>Open Board</a>
      </div>
      {project.description && <p className="project-description">{project.description}</p>}
      {repository && <p><a href={repository} target="_blank" rel="noreferrer">GitHub repository</a></p>}
      <h3>Members</h3>
      <ul className="project-members">
        {details.members.map((member) => (
          <li key={member.id}>
            <a href={'/skills?project=' + project.id + '&member=' + member.id}>{member.name}</a>
            {member.id === project.created_by ? ' (lead)' : ''}
            {member.skills?.length > 0 && <small> · {member.skills.join(', ')}</small>}
          </li>
        ))}
      </ul>
      {isLead && (
        <>
          <form className="project-invite" onSubmit={invite}>
            <label>Invite by email or username
              <input name="identifier" required maxLength={255} list="saved-teammates" />
            </label>
            <datalist id="saved-teammates">
              {savedTeammates.map((member) => <option key={member.id} value={member.username} label={member.name} />)}
            </datalist>
            <button disabled={pending}>Send invitation</button>
          </form>
          {error && <p role="alert">{error}</p>}
          {notice && <p role="status">{notice}</p>}
        </>
      )}
    </section>
  )
}

export default function ProjectsPage({ request, projects, user, project, onSelect, onJoin }) {
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function create(event) {
    event.preventDefault()
    const form = event.currentTarget
    setPending(true)
    setError('')
    try {
      const data = await request('/projects', { method: 'POST', body: Object.fromEntries(new FormData(form)) })
      form.reset()
      onJoin(data.project)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="projects-page">
      <h1>Projects</h1>
      <div className="projects-grid">
        <section className="project-panel">
          <h2>Create project</h2>
          <form onSubmit={create}>
            <label>Project name<input name="name" required maxLength={255} /></label>
            <label>Description<textarea name="description" required rows={4} maxLength={10000} /></label>
            <label>GitHub repository URL (optional)
              <input type="url" name="github_url" maxLength={255} placeholder="https://github.com/owner/repo" />
            </label>
            <details className="project-github-help">
              <summary>GitHub setup for automatic issues</summary>
              <p>A personal access token is a secret that lets TeamFlow create issues on your behalf. TeamFlow uses the repository URL above.</p>
              <ol>
                <li>
                  Enable Issues for your repository and create a fine-grained token. Under repository access,
                  select that repository and grant <strong>Issues: Read and write</strong>.
                  {' '}<a href="https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#creating-a-fine-grained-personal-access-token"
                    target="_blank" rel="noreferrer">GitHub token tutorial</a>
                </li>
                <li>
                  Save a token for the repository or its owner under <a href="/settings#github-issues">Settings → GitHub Issues</a>.
                  You can create the project and finish GitHub setup later.
                </li>
              </ol>
            </details>
            {error && <p role="alert">{error}</p>}
            <button disabled={pending}>{pending ? 'Creating project…' : 'Create project'}</button>
          </form>
        </section>
        <Invitations request={request} onJoin={onJoin} />
      </div>
      {projects.length > 0 && (
        <>
          <label className="project-picker">Your projects
            <select value={project?.id ?? ''} onChange={(event) => onSelect(Number(event.target.value))}>
              {projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          {project && <ProjectDetails key={project.id} project={project} user={user} request={request} />}
        </>
      )}
    </div>
  )
}
