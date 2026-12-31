import PageSkeleton, { SidebarSkeleton, SkeletonBar } from '../../PageSkeleton'
import ThemePicker from '../../ThemePicker'
import { useCallback, useEffect, useState } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { clearSession, readSession } from '../../session'
import { adminFeatures } from './admin-features'
import { api } from './api'
import Adoption from './Adoption'
import { ModerationDetail, ModerationList } from './Moderation'
import Overview from './Overview'
import PlatformLayout from './PlatformLayout'
import { ProjectDetail, ProjectEditRoute, ProjectForm, ProjectList } from './Projects'
import Reports from './Reports'
import Subscriptions from './Subscriptions'
import { TaskDetail, TaskEditRoute, TaskForm, TaskList } from './Tasks'
import { UserDetail, UserList } from './Users'
import './App.css'
import './Platform.css'

function goToSignIn() {
  const params = new URLSearchParams({ area: 'admin' })
  const route = window.location.hash
  if (route.startsWith('#/') && route !== '#/') params.set('adminRoute', route)
  window.location.replace(`/login?${params}`)
}

function Brand() {
  return <div className="brand"><span aria-hidden="true" />TeamFlow</div>
}

function App() {
  const location = useLocation()
  const [token] = useState(readSession)
  const [user, setUser] = useState(null)
  const [notice, setNotice] = useState('')
  const [sessionError, setSessionError] = useState('')
  const [retryCount, setRetryCount] = useState(0)
  const [signingOut, setSigningOut] = useState(false)

  const request = useCallback(async (path, options) => {
    try {
      return await api(path, { ...options, token })
    } catch (error) {
      if (!options?.signal?.aborted && error.status === 401) {
        clearSession()
        goToSignIn()
      }
      throw error
    }
  }, [token])

  useEffect(() => {
    if (!token) {
      goToSignIn()
      return
    }
    if (user) return
    const controller = new AbortController()

    api('/user', { token, signal: controller.signal })
      .then((data) => setUser(data.user))
      .catch((error) => {
        if (error.name === 'AbortError') return
        if (error.status === 401 || error.status === 403) {
          if (error.status === 401) clearSession()
          goToSignIn()
          return
        }
        setSessionError('TeamFlow could not verify your session. Try again.')
      })

    return () => controller.abort()
  }, [token, user, retryCount])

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
    clearSession()
    window.location.replace('/login')
  }

  if (!user && !sessionError) {
    const collapsed = localStorage.getItem('teamflow.admin-sidebar.collapsed') === 'true'
    return <div className="admin-shell tf-admin-loading-shell">
      <aside className="admin-sidebar" data-collapsed={collapsed} style={{ display: 'flex', flexDirection: 'column' }}><SidebarSkeleton count={6} /></aside>
      <div className="admin-main"><header className="tf-admin-skeleton-header"><SkeletonBar className="tf-skeleton-line" /></header><main className="page platform-page"><PageSkeleton label={token ? 'Checking administrator session' : 'Opening TeamFlow sign-in'} /></main></div>
    </div>
  }

  if (!user) {
    return (
      <main className="session-state">
        <Brand />
        {sessionError ? (
          <>
            <p className="alert" role="alert">{sessionError}</p>
            <button className="primary" onClick={() => { setSessionError(''); setRetryCount((count) => count + 1) }}>Try again</button>
          </>
        ) : <p role="status">{token ? 'Checking your administrator session…' : 'Opening TeamFlow sign-in…'}</p>}
      </main>
    )
  }

  return (
    <PlatformLayout user={user} signingOut={signingOut} onSignOut={signOut}>
        {notice && <p className="alert" role="alert">{notice}</p>}
        <Routes>
          <Route path="/settings" element={<section className="panel">
            <h1>Account settings</h1>
            <p>{user.name}</p><p>{user.email}</p>
            <label>Color theme<ThemePicker /></label>
          </section>} />
          <Route index element={<Overview request={request} />} />
          <Route path="/users" element={<UserList key={location.search} request={request} />} />
          <Route path="/users/:id" element={<UserDetail request={request} />} />
          <Route path="/projects" element={<ProjectList key={location.search} request={request} />} />
          <Route path="/projects/new" element={<ProjectForm request={request} />} />
          <Route path="/projects/:id" element={<ProjectDetail request={request} />} />
          <Route path="/projects/:id/edit" element={<ProjectEditRoute request={request} />} />
          <Route path="/tasks" element={<TaskList key={`${location.search}:${location.state?.project?.id ?? ''}`} request={request} />} />
          <Route path="/tasks/new" element={<TaskForm request={request} />} />
          <Route path="/tasks/:id" element={<TaskDetail request={request} />} />
          <Route path="/tasks/:id/edit" element={<TaskEditRoute request={request} />} />
          <Route path="/reports" element={<Reports request={request} />} />
          {adminFeatures.productInsights && <Route path="/adoption" element={<Adoption request={request} />} />}
          {adminFeatures.subscriptions && <Route path="/subscriptions" element={<Subscriptions request={request} />} />}
          {adminFeatures.moderation && <>
            <Route path="/moderation" element={<ModerationList request={request} />} />
            <Route path="/moderation/:id" element={<ModerationDetail request={request} />} />
          </>}
          <Route path="*" element={<p className="panel">Page not found.</p>} />
        </Routes>
    </PlatformLayout>
  )
}

export default App
