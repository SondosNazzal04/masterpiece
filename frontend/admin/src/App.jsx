import { useCallback, useEffect, useState } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
import { api } from './api'
import Overview from './Overview'
import { ProjectDetail, ProjectEditRoute, ProjectForm, ProjectList } from './Projects'
import Reports from './Reports'
import { TaskDetail, TaskEditRoute, TaskForm, TaskList } from './Tasks'
import { UserDetail, UserList } from './Users'
import './App.css'

const tokenKey = 'teamflow.admin.token'

function SignIn({ onSignIn, notice }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(null)

  async function submit(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setPending(true)
    setError(null)

    try {
      onSignIn(await api('/login', { method: 'POST', body: values }))
    } catch (failure) {
      setError(failure.message === 'Failed to fetch' ? 'TeamFlow could not reach the API. Try again.' : failure.message)
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-intro" aria-label="TeamFlow administration">
        <Brand />
        <div className="auth-intro-copy">
          <p className="eyebrow">TeamFlow administration</p>
          <h1>Student projects at a glance.</h1>
          <p>Manage accounts, track team projects, and see where work needs attention.</p>
        </div>
      </section>
      <section className="auth-workspace" aria-labelledby="signin-title">
        <div className="auth-form-wrap">
          <h2 id="signin-title">Admin sign in</h2>
          <p className="muted">Use your TeamFlow administrator account.</p>
          {notice && !error && <p className="alert" role="status">{notice}</p>}
          {error && <p className="alert" role="alert">{error}</p>}
          <form className="form-stack" onSubmit={submit}>
            <label>Email<input name="email" type="email" autoComplete="username" required /></label>
            <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
            <button className="primary" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
          </form>
        </div>
      </section>
    </main>
  )
}

function Brand() {
  return <div className="brand"><span aria-hidden="true" />TeamFlow</div>
}

function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem(tokenKey))
  const [user, setUser] = useState(null)
  const [notice, setNotice] = useState('')
  const [sessionError, setSessionError] = useState('')
  const [retryCount, setRetryCount] = useState(0)
  const [signingOut, setSigningOut] = useState(false)

  const endSession = useCallback((message = '') => {
    sessionStorage.removeItem(tokenKey)
    setToken(null)
    setUser(null)
    setNotice(message)
  }, [])

  const request = useCallback(async (path, options) => {
    try {
      return await api(path, { ...options, token })
    } catch (error) {
      if (!options?.signal?.aborted && (error.status === 401 || error.status === 403)) {
        endSession('Your administrator session has ended. Sign in again.')
      }
      throw error
    }
  }, [token, endSession])

  useEffect(() => {
    if (!token || user) return
    const controller = new AbortController()

    api('/user', { token, signal: controller.signal })
      .then((data) => setUser(data.user))
      .catch((error) => {
        if (error.name === 'AbortError') return
        if (error.status === 401 || error.status === 403) {
          sessionStorage.removeItem(tokenKey)
          setToken(null)
          setNotice('Your administrator session has ended. Sign in again.')
          return
        }
        setSessionError('TeamFlow could not verify your session. Try again.')
      })

    return () => controller.abort()
  }, [token, user, retryCount])

  function signIn(data) {
    sessionStorage.setItem(tokenKey, data.token)
    setNotice('')
    setToken(data.token)
    setUser(data.user)
  }

  async function signOut() {
    setSigningOut(true)
    setNotice('')
    try {
      await api('/logout', { token, method: 'POST' })
    } catch (error) {
      if (error.status !== 401 && error.status !== 403) {
        setNotice('Sign-out failed. Try again.')
        return
      }
    } finally {
      setSigningOut(false)
    }
    endSession()
  }

  if (!token) return <SignIn onSignIn={signIn} notice={notice} />

  if (!user) {
    return (
      <main className="session-state">
        <Brand />
        {sessionError ? (
          <>
            <p className="alert" role="alert">{sessionError}</p>
            <button className="primary" onClick={() => { setSessionError(''); setRetryCount((count) => count + 1) }}>Try again</button>
          </>
        ) : <p role="status">Checking your administrator session…</p>}
      </main>
    )
  }

  return (
    <>
      <header className="topbar">
        <Brand />
        <div className="account">
          <span>{user.name}</span>
          <button onClick={signOut} disabled={signingOut}>{signingOut ? 'Signing out…' : 'Sign out'}</button>
        </div>
      </header>
      <nav className="main-nav" aria-label="Administration">
        <NavLink to="/" end>Overview</NavLink>
        <NavLink to="/users">Users</NavLink>
        <NavLink to="/projects">Projects</NavLink>
        <NavLink to="/tasks">Tasks</NavLink>
        <NavLink to="/reports">Project health</NavLink>
      </nav>
      <main className="page">
        {notice && <p className="alert" role="alert">{notice}</p>}
        <Routes>
          <Route index element={<Overview request={request} />} />
          <Route path="/users" element={<UserList request={request} />} />
          <Route path="/users/:id" element={<UserDetail request={request} />} />
          <Route path="/projects" element={<ProjectList request={request} />} />
          <Route path="/projects/new" element={<ProjectForm request={request} />} />
          <Route path="/projects/:id" element={<ProjectDetail request={request} />} />
          <Route path="/projects/:id/edit" element={<ProjectEditRoute request={request} />} />
          <Route path="/tasks" element={<TaskList request={request} />} />
          <Route path="/tasks/new" element={<TaskForm request={request} />} />
          <Route path="/tasks/:id" element={<TaskDetail request={request} />} />
          <Route path="/tasks/:id/edit" element={<TaskEditRoute request={request} />} />
          <Route path="/reports" element={<Reports request={request} />} />
          <Route path="*" element={<p className="panel">Page not found.</p>} />
        </Routes>
      </main>
    </>
  )
}

export default App
