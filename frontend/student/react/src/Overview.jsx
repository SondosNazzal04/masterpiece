import PageSkeleton from '../../../PageSkeleton'
import { useEffect, useState } from 'react'
import { statusLabels } from './task-statuses'
import './overview.css'

function Workload({ members, tasks }) {
  const open = tasks.filter((task) => task.status !== 'done')
  const counts = new Map()
  for (const task of open) {
    const id = task.assignee_id
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  const rows = members.map((member) => ({ ...member, count: counts.get(member.id) ?? 0 }))
    .sort((first, second) => second.count - first.count)
  const unassigned = open.filter((task) => !members.some((member) => member.id === task.assignee_id)).length
  if (unassigned) rows.push({ id: 'unassigned', name: 'Unassigned', count: unassigned })
  const scale = Math.max(1, ...rows.map((row) => row.count))

  return (
    <section className="overview-panel">
      <div className="overview-panel-heading">
        <h2>Team workload</h2>
        <p>Unfinished tasks by assignee</p>
      </div>
      {open.length === 0 ? <p className="overview-empty">No unfinished tasks in this project.</p> : (
        <ul className="workload-list">
          {rows.map(({ id, name, count }) => (
            <li key={id}>
              <div className="workload-label"><span>{name}</span><strong>{count}</strong></div>
              <div className="workload-track" aria-hidden="true">
                <div style={{ width: (count / scale * 100) + '%' }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function ProjectOverview({ project, user, request }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const boardUrl = '/board?project=' + project.id

  useEffect(() => {
    let current = true
    request('/projects/' + project.id + '/tasks').then(
      (result) => { if (current) setData(result) },
      (failure) => { if (current) setError(failure.message) },
    )
    return () => { current = false }
  }, [request, project.id, attempt])

  if (!data && !error) return <PageSkeleton page="Overview" heading={false} label="Loading project overview" />

  const tasks = data?.tasks ?? []
  const done = tasks.filter((task) => task.status === 'done').length
  const completion = tasks.length ? Math.round(done / tasks.length * 100) : 0
  const metrics = [
    { name: 'Total tasks', count: tasks.length, tone: 'neutral' },
    { name: 'In progress', count: tasks.filter((task) => task.status === 'progress').length, tone: 'blue' },
    { name: 'In review', count: tasks.filter((task) => task.status === 'review').length, tone: 'amber' },
    { name: 'GitHub issues linked', count: tasks.filter((task) => task.github_issue_url).length, tone: 'green' },
  ]
  const mine = tasks.filter((task) => task.assignee_id === user.id && task.status !== 'done')

  return (
    <>
      <section className="overview-hero">
        <div className="overview-hero-copy">
          <h2>{project.name}</h2>
          {project.description && <p>{project.description}</p>}
          <a className="action-link overview-board-link" href={boardUrl}>Open Board <span aria-hidden="true">↗</span></a>
        </div>
        {data && (
          <div className="overview-completion">
            <div className="overview-ring" style={{ '--completion': completion + '%' }}>
              <span>{completion}%</span>
            </div>
            <div><strong>Completed</strong><p>{done} of {tasks.length} tasks</p></div>
          </div>
        )}
      </section>
      {error && (
        <section className="overview-panel">
          <p role="alert">{error}</p>
          <button onClick={() => { setError(''); setAttempt(attempt + 1) }}>Retry overview</button>
        </section>
      )}
      {data && (
        <>
          <dl className="overview-metrics">
            {metrics.map(({ name, count, tone }) => (
              <div key={name} className="overview-metric" data-tone={tone}>
                <dt><span aria-hidden="true" />{name}</dt>
                <dd>{count}</dd>
              </div>
            ))}
          </dl>
          <div className="overview-details">
            <Workload members={data.members} tasks={tasks} />
            <section className="overview-panel">
              <div className="overview-panel-heading overview-tasks-heading">
                <div><h2>My tasks</h2><p>Open tasks assigned to you</p></div>
                <a href={boardUrl}>View Board</a>
              </div>
              {mine.length === 0 ? <p className="overview-empty">You have no open tasks in this project.</p> : (
                <ul className="overview-task-list">
                  {mine.slice(0, 5).map((task) => (
                    <li key={task.id}>
                      <span>{task.title}</span>
                      <span className="task-status-pill" data-status={task.status}>{statusLabels[task.status]}</span>
                    </li>
                  ))}
                  {mine.length > 5 && <li><a href={boardUrl}>View all {mine.length} open tasks</a></li>}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </>
  )
}

export default function Overview({ project, projects, user, request, onSelect }) {
  return (
    <div className="overview">
      <header className="overview-header">
        <div>
          <h1>Project overview</h1>
          <p>Track progress and see how work is distributed across your team.</p>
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
      {project ? <ProjectOverview key={project.id} project={project} user={user} request={request} /> : (
        <section className="overview-panel">
          <h2>No projects yet</h2>
          <p>Create a project to start tracking tasks and team workload.</p>
          <a className="action-link" href="/projects">Create a project</a>
        </section>
      )}
    </div>
  )
}
