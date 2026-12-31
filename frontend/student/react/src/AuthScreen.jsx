import ThemePicker from '../../../ThemePicker'
import { useState } from 'react'
import { api } from './api'

export default function AuthScreen({ registration, adminRequested, onSession }) {
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setPending(true)
    setError('')
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    try {
      const session = await api(registration ? '/register' : '/login', null, { method: 'POST', body: fields })
      await onSession(session)
    } catch (failure) {
      setError(failure.message === 'Failed to fetch' ? 'TeamFlow could not reach the server. Try again.' : failure.message)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-brand">
        <div><span className="student-brand-mark" aria-hidden="true" />TeamFlow</div>
        <p>Plan projects.<br />Share the work.</p>
      </div>
      <main className="sign-in">
          <ThemePicker />
        <h1>{registration ? 'Create a student account' : 'Sign in'}</h1>
        {adminRequested && !registration && <p className="auth-context">Use your administrator account to open the admin dashboard.</p>}
        <form onSubmit={submit}>
          {registration && (
            <>
              <label>Name<input name="name" autoComplete="name" required maxLength={100} /></label>
              <label>Username<input name="username" autoComplete="username" required maxLength={40} /></label>
            </>
          )}
          <label>Email<input type="email" name="email" autoComplete={registration ? 'email' : 'username'} required maxLength={255} /></label>
          <label>Password
            <input type="password" name="password" autoComplete={registration ? 'new-password' : 'current-password'}
              required minLength={registration ? 8 : undefined} maxLength={255} />
          </label>
          {registration && (
            <label>Confirm password<input type="password" name="password_confirmation" autoComplete="new-password" required /></label>
          )}
          {error && <p role="alert">{error}</p>}
          <button disabled={pending}>
            {registration ? (pending ? 'Creating account…' : 'Create account') : (pending ? 'Signing in…' : 'Sign in')}
          </button>
        </form>
        <p className="auth-option">
          {registration ? <>Already have an account? <a href="/login">Sign in</a></>
            : <>New to TeamFlow? <a href="/signup">Create a student account</a></>}
        </p>
      </main>
    </div>
  )
}
