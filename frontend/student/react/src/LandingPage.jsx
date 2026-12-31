import ThemePicker from '../../../ThemePicker'
import './landing.css'

const features = [
  {
    icon: '▤',
    title: 'Projects and task boards',
    description: 'Invite teammates by username or email, assign work, and move tasks from To Do through review and completion.',
  },
  {
    icon: '✦',
    title: 'AI task suggestions',
    description: 'Turn a project description into draft tasks. The lead can approve or decline each draft and can create tasks manually at any time.',
  },
  {
    icon: '↗',
    title: 'GitHub issue sync',
    description: 'Connect your repository so new tasks can create linked GitHub issues, whether you write them yourself or approve an AI draft.',
  },
  {
    icon: '◎',
    title: 'Workload and commit review',
    description: 'See who has the most unfinished work and review recent public GitHub commits for vague messages and inconsistent formatting.',
  },
]

function PhotoPlaceholder({ label }) {
  return (
    <div className="landing-photo" role="img" aria-label={`Photo placeholder for ${label.toLowerCase()}`}>
      <div className="landing-photo-label" aria-hidden="true">
        <span className="landing-photo-icon" />
        <span>{label}</span>
      </div>
    </div>
  )
}

function Brand() {
  return (
    <a className="landing-brand" href="/" aria-label="TeamFlow home">
      <span className="student-brand-mark" aria-hidden="true" />TeamFlow
    </a>
  )
}

export default function LandingPage({ signedIn }) {
  const primary = signedIn ? { href: '/overview', label: 'Open workspace' } : { href: '/signup', label: 'Create an account' }

  return (
    <div className="landing-page" id="top">
      <header className="landing-header landing-width">
        <Brand />
        <nav className="landing-nav" aria-label="TeamFlow information">
          <a href="#features">Features</a>
          <a href="#roadmap">Roadmap</a>
        </nav>
          <ThemePicker />
        <a className="landing-sign-in" href={signedIn ? '/overview' : '/login'}>{signedIn ? 'Workspace' : 'Sign in'}</a>
      </header>

      <main className="landing-main landing-width">
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-hero-copy">
            <p className="landing-context">Project management for student teams</p>
            <h1 id="landing-title">Build together.<br /><em>Know what’s next.</em></h1>
            <p className="landing-intro">Plan your project, share the work, and connect your GitHub repository. See what’s moving and where your team needs help.</p>
            <div className="landing-actions">
              <a className="landing-button" href={primary.href}>{primary.label} <span aria-hidden="true">↗</span></a>
              <a className="landing-jump" href="#features">Explore features <span aria-hidden="true">↓</span></a>
            </div>
          </div>
          <PhotoPlaceholder label="Team planning photo" />
        </section>

        <section className="landing-features" id="features" aria-labelledby="features-title">
          <h2 id="features-title">From project idea to done</h2>
          <div className="landing-feature-grid">
            {features.map(({ icon, title, description }) => (
              <article key={title} className="landing-feature">
                <span className="landing-feature-icon" aria-hidden="true">{icon}</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-roadmap" id="roadmap" aria-labelledby="roadmap-title">
          <PhotoPlaceholder label="Code review photo" />
          <div className="landing-roadmap-copy">
            <p className="landing-context">Roadmap</p>
            <h2 id="roadmap-title">Better habits, one task at a time</h2>
            <dl>
              <div>
                <dt>Link completion to the work</dt>
                <dd>Use commit references and a task’s Definition of Done to help confirm when a task or issue can close.</dd>
              </div>
              <div>
                <dt>Finish before starting more</dt>
                <dd>Give students a nudge when they start another assigned task before finishing work already in progress.</dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="landing-next" aria-labelledby="next-title">
          <h2 id="next-title">Give your team a place to start.</h2>
          <a className="landing-button" href={primary.href}>{primary.label} <span aria-hidden="true">↗</span></a>
        </section>
      </main>

      <footer className="landing-footer landing-width">
        <Brand />
        <a href="#top">Back to top ↑</a>
      </footer>
    </div>
  )
}
