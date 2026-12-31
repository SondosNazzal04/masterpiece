import PageSkeleton from './PageSkeleton'
import { useId, useState } from 'react'
import { formatDate, useResource } from './resource'
import './github-commit-review.css'

export default function GitHubCommitReview({ project, request, heading: Heading = 'h2', setup }) {
  const titleId = useId()
  const [started, setStarted] = useState(false)
  const [flaggedOnly, setFlaggedOnly] = useState(false)
  const repository = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/i.test(project.github_url ?? '')
    ? project.github_url : null
  const activity = useResource(request, started && repository ? `/projects/${project.id}/github` : null)

  return <section className="commit-review" aria-labelledby={titleId}>
    <Heading id={titleId}>GitHub commit review</Heading>
    {!repository ? <div className="commit-empty">
      <p className="muted">Add a public GitHub repository to review this project’s commits.</p>
      {setup}
    </div> : <>
      <p className="repository-link"><a href={repository} target="_blank" rel="noreferrer">{new URL(repository).pathname.replace(/^\/|\/$/g, '')} on GitHub</a></p>
      {!started ? <>
        <p className="muted">Check up to 10 recent commits for vague subjects and Conventional Commits format.</p>
        <button type="button" className="primary" onClick={() => setStarted(true)}>Check recent commits</button>
      </> : <CommitActivity activity={activity} flaggedOnly={flaggedOnly} onFilter={setFlaggedOnly} />}
    </>}
  </section>
}

function CommitActivity({ activity, flaggedOnly, onFilter }) {
  const { data, error, reload } = activity

  if (error) return <div className="commit-empty">
    <p role="alert">{error.message}</p>
    <button type="button" onClick={reload}>Try again</button>
  </div>
  if (!data) return <PageSkeleton heading={false} section label="Checking recent commits" />
  if (data.state !== 'available') return <div className="commit-empty">
    <p className="muted" role="status">{data.message}</p>
    {data.state === 'unavailable' && <button type="button" onClick={reload}>Try again</button>}
  </div>

  return <CommitResults result={data} flaggedOnly={flaggedOnly} onFilter={onFilter} />
}

function CommitResults({ result, flaggedOnly, onFilter }) {
  const commits = result.commits
  const visible = flaggedOnly ? commits.filter((commit) =>
    commit.vague || !commit.conventional || commit.potential_sensitive_files?.length,
  ) : commits

  return <>
    <dl className="commit-summary">
      <div><dt>Commits checked</dt><dd>{commits.length}</dd></div>
      <div><dt>Vague subjects</dt><dd>{commits.filter((commit) => commit.vague).length}</dd></div>
      <div><dt>Outside convention</dt><dd>{commits.filter((commit) => !commit.conventional).length}</dd></div>
    </dl>
    <p className="muted">Use <code>type(scope): describe the change</code>, for example <code>fix(board): preserve task order</code>. Scope is optional.</p>
    <p className="muted">Filenames checked in {result.filenames_checked} of {commits.length} commits.</p>
    <label className="commit-filter"><input type="checkbox" checked={flaggedOnly} onChange={(event) => onFilter(event.target.checked)} /> Flagged commits only</label>
    {visible.length === 0 ? <p className="muted" role="status">No flagged commits in this sample.</p> : (
      <ul className="commit-list">
        {visible.map((commit) => <li key={commit.sha}>
          <a href={commit.url} target="_blank" rel="noreferrer">{commit.subject || '(No commit subject)'}</a>
          <small>{commit.sha.slice(0, 7)} · {commit.author || 'Unknown author'} · {formatDate(commit.date)}</small>
          <div className="commit-flags">
            <span className={commit.conventional ? 'commit-badge' : 'commit-badge commit-badge-warning'}>
              {commit.conventional ? 'Conventional format' : 'Outside convention'}
            </span>
            {commit.vague && <span className="commit-badge commit-badge-warning">Vague subject</span>}
          </div>
          {commit.potential_sensitive_files?.map((filename) => <p className="commit-note" key={filename}>
            Potentially sensitive filename <code>{filename}</code>
          </p>)}
        </li>)}
      </ul>
    )}
  </>
}
