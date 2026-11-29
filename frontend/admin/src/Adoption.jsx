import { LoadState, Progress } from './workspace'
import { useResource } from './resources'

export default function Adoption({ request }) {
  const resource = useResource(request, '/adoption')
  return <>
    <div className="page-heading"><h1>Product insights</h1><p className="muted">See which TeamFlow workflows student teams use.</p></div>
    <LoadState resource={resource} label="Loading product insights…">
      {(data) => <>
        <div className="two-panels">
          <section className="panel">
            <h2>GitHub adoption</h2>
            <dl className="signal-list">
              <div><dt>Projects with a GitHub URL configured</dt><dd><Progress finished={data.github_projects} total={data.total_projects} emptyLabel="No projects" /></dd></div>
              <div><dt>Students in projects with a repository URL</dt><dd>{data.students_in_github_projects}</dd></div>
            </dl>
          </section>
          <section className="panel">
            <h2>Project activity</h2>
            <dl className="signal-list">
              <div><dt>Students in at least one project</dt><dd><Progress finished={data.students_in_projects} total={data.student_accounts} emptyLabel="No student accounts" /></dd></div>
              <div><dt>Projects with a task update in the last 7 days</dt><dd>{data.active_project_work}</dd></div>
              <div><dt>Tasks created in the last 7 days</dt><dd>{data.tasks_created_this_week}</dd></div>
            </dl>
          </section>
        </div>
        <section className="panel detail-gap">
          <h2>What to test for Premium</h2>
          <dl className="signal-list">
            <div><dt>Free accounts in projects with a GitHub URL</dt><dd>{data.free_students_in_github_projects}</dd></div>
            <div><dt>Free accounts assigned a task updated in the last 7 days</dt><dd>{data.free_students_with_recent_tasks}</dd></div>
          </dl>
          <p className="muted">Test richer GitHub reporting with teams that already link a repository, and advanced project health with teams that regularly update tasks. These counts measure current usage.</p>
        </section>
      </>}
    </LoadState>
  </>
}
