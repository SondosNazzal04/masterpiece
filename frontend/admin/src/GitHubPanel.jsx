import { useState } from 'react'
import { formatDate, useResource } from './resources'
import { LoadState } from './workspace'

export default function GitHubPanel({ project, request }) {
  const [started, setStarted] = useState(false)
  const activity = useResource(request, started ? `/projects/${project.id}/github` : null)

  return <section className="panel integration-panel">
    <h2>GitHub activity</h2>
    {!project.github_url ? <p className="muted">Add a public repository URL when editing this project.</p> : <>
      <p className="repository-link"><a href={project.github_url} target="_blank" rel="noreferrer">{project.github_url}</a></p>
      {!started ? <button onClick={() => setStarted(true)}>Load commit activity</button> : (
        <LoadState resource={activity} label="Loading commit activity…">
          {(result) => result.state !== 'available' ? <>
            <p className="muted">{result.message}</p>
            {result.state === 'unavailable' && <button onClick={activity.reload}>Try again</button>}
          </> : <>
            <p className="muted">Checked filenames in {result.filenames_checked} of {Math.min(3, result.commits.length)} recent commits.</p>
            <ul className="commit-list">
              {result.commits.map((commit) => <li key={commit.sha}>
                <a href={commit.url} target="_blank" rel="noreferrer">{commit.subject || '(No commit subject)'}</a>
                <small>{commit.sha.slice(0, 7)} · {commit.author || 'Unknown author'} · {formatDate(commit.date)}</small>
                {commit.vague && <p className="commit-note">Vague message. Name the change or its purpose.</p>}
                {commit.potential_sensitive_files?.map((filename) => <p className="commit-note" key={filename}>
                  Potential sensitive file <code>{filename}</code>
                </p>)}
              </li>)}
            </ul>
          </>}
        </LoadState>
      )}
    </>}
  </section>
}
