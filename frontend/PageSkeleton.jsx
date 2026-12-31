import './loading.css'

export function SkeletonBar({ className = '' }) {
  return <span className={'tf-skeleton-bar ' + className} aria-hidden="true" />
}

export function SidebarSkeleton({ count = 4 }) {
  return <div className="tf-skeleton-sidebar" aria-hidden="true">
    <SkeletonBar className="tf-skeleton-brand" />
    <div className="tf-skeleton-nav">{Array.from({ length: count }, (_, index) =>
      <div className="tf-skeleton-nav-row" key={index}><SkeletonBar className="tf-skeleton-icon" /><SkeletonBar className="tf-skeleton-line" /></div>)}</div>
    <div className="tf-skeleton-account"><SkeletonBar className="tf-skeleton-avatar" /><SkeletonBar className="tf-skeleton-line" /><SkeletonBar className="tf-skeleton-icon" /><SkeletonBar className="tf-skeleton-icon" /></div>
  </div>
}

function SkeletonCard({ rows = 3 }) {
  return <div className="tf-skeleton-card">
    {Array.from({ length: rows }, (_, index) => <SkeletonBar key={index} className={index === 0 ? 'tf-skeleton-card-title' : 'tf-skeleton-line'} />)}
  </div>
}

export default function PageSkeleton({ page = 'Overview', label = 'Loading page', heading = true, section = false }) {
  const kind = page.toLowerCase()
  return <div className={'tf-page-skeleton' + (section ? ' tf-section-skeleton' : '')} role="status" aria-label={label}>
    <div aria-hidden="true" className="tf-skeleton-content">
      {heading && <div className="tf-skeleton-header"><div><SkeletonBar className="tf-skeleton-heading" /><SkeletonBar className="tf-skeleton-subtitle" /></div><SkeletonBar className="tf-skeleton-button" /></div>}
      {section ? <SkeletonCard /> : kind === 'board' ? <>
        <div className="tf-skeleton-toolbar"><SkeletonBar className="tf-skeleton-button" /><SkeletonBar className="tf-skeleton-button" /></div>
        <div className="tf-skeleton-board">{[0, 1, 2, 3].map(index => <div className="tf-skeleton-column" key={index}><SkeletonBar className="tf-skeleton-column-title" /><SkeletonCard rows={2} /><SkeletonCard rows={2} /><SkeletonCard rows={2} /></div>)}</div>
      </> : kind === 'overview' ? <>
        <SkeletonCard rows={3} />
        <div className="tf-skeleton-metrics">{[0, 1, 2, 3].map(index => <SkeletonCard key={index} rows={2} />)}</div>
        <div className="tf-skeleton-two"><SkeletonCard rows={5} /><SkeletonCard rows={5} /></div>
      </> : kind === 'settings' || kind === 'projects' ? <>
        <div className="tf-skeleton-two"><SkeletonCard rows={5} /><SkeletonCard rows={5} /></div><SkeletonCard rows={4} /><SkeletonCard rows={3} />
      </> : <>
        <div className="tf-skeleton-metrics">{[0, 1, 2].map(index => <SkeletonCard key={index} rows={2} />)}</div>
        <SkeletonCard rows={7} />
      </>}
    </div>
  </div>
}
