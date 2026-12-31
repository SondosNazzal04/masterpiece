import PageSkeleton from '../../../PageSkeleton'
import GitHubCommitReview from '../../../GitHubCommitReview'
import { useResource } from '../../../resource'
import './overview.css'

export default function ProjectHealth({ project, projects, request, onSelect }) {
  const details = useResource(request, project ? `/projects/${project.id}` : null)

  if (project && !details.data && !details.error) return <PageSkeleton page="Project health" label="Loading project health" />

  return (
    <div className="overview">
      <header className="overview-header">
        <div>
          <h1>Project health</h1>
          <p>Review commit messages for your team’s public GitHub repositories.</p>
        </div>
        {project && (
          <label className="overview-picker">
            Project
            <select value={project.id} onChange={(event) => onSelect(Number(event.target.value))}>
              {projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        )}
      </header>
      <div className="overview-panel">
        {!project && <p>Join or <a href="/projects">create a project</a> to review its commits.</p>}
        {project && !details.data && (details.error ? <>
          <p role="alert">{details.error.message}</p>
          <button type="button" onClick={details.reload}>Try again</button>
        </> : <PageSkeleton heading={false} section label="Loading project" />)}
        {details.data && <GitHubCommitReview key={`${project.id}:${details.data.project.github_url ?? ''}`}
          project={details.data.project} request={request}
          setup={<p className="muted">For an existing project, ask a TeamFlow administrator to add the repository URL.</p>} />}
      </div>
    </div>
  )
}
