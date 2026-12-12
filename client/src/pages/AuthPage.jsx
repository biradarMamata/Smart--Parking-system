import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/auth'

export function AuthPage({ mode }) {
  const isRegister = mode === 'register'
  const { user, login, register } = useAuth()
  const navigate = useNavigate()
  const [values, setValues] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to={user.role === 'admin' ? '/admin' : '/dashboard'} replace />

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const currentUser = isRegister ? await register(values) : await login(values)
      navigate(currentUser.role === 'admin' ? '/admin' : '/dashboard')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="auth-layout">
      <div className="auth-aside">
        <div className="eyebrow"><span className="live-dot" /> City parking, considered</div>
        <h1>Your next stop,<br /><em>already sorted.</em></h1>
        <p>Find a real space, reserve it in advance, and spend less time circling the block.</p>
        <div className="auth-aside-detail"><span>01</span><span>Clear availability. Straightforward booking.</span></div>
      </div>
      <div className="auth-form-wrap">
        <div className="section-kicker">{isRegister ? 'Get started' : 'Welcome back'}</div>
        <h2>{isRegister ? 'Create your account' : 'Sign in to Parkline'}</h2>
        <p className="muted">{isRegister ? 'Your next parking space is a few details away.' : 'Pick up where you left off.'}</p>
        {error && <div className="form-alert" role="alert">{error}</div>}
        <form className="form-stack" onSubmit={submit}>
          {isRegister && (
            <label>
              Full name
              <input autoComplete="name" required minLength="2" maxLength="80" value={values.name}
                onChange={(event) => setValues({ ...values, name: event.target.value })} />
            </label>
          )}
          <label>
            Email address
            <input type="email" autoComplete="email" required value={values.email}
              onChange={(event) => setValues({ ...values, email: event.target.value })} />
          </label>
          <label>
            Password
            <input type="password" autoComplete={isRegister ? 'new-password' : 'current-password'}
              minLength={isRegister ? 8 : undefined} required value={values.password}
              onChange={(event) => setValues({ ...values, password: event.target.value })} />
          </label>
          <button className="button button-primary button-wide" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
            {!busy && <span aria-hidden="true">↗</span>}
          </button>
        </form>
        <p className="auth-switch">
          {isRegister ? 'Already have an account?' : 'New to Parkline?'}{' '}
          <Link to={isRegister ? '/login' : '/register'}>{isRegister ? 'Sign in' : 'Create an account'}</Link>
        </p>
      </div>
    </section>
  )
}
