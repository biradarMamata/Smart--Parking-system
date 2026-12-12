import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/auth'

export function AppShell({ children }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [navOpen, setNavOpen] = useState(false)

  const signOut = () => {
    logout()
    navigate('/')
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <Link className="brand" to="/" aria-label="Parkline home">
          <span className="brand-mark" aria-hidden="true">P</span>
          <span>parkline<span className="brand-period">.</span></span>
        </Link>
        <button className="mobile-nav-toggle" type="button" aria-expanded={navOpen}
          aria-controls="primary-navigation" onClick={() => setNavOpen((open) => !open)}>
          {navOpen ? 'Close' : 'Menu'}
        </button>
        <nav className={`main-nav ${navOpen ? 'main-nav-open' : ''}`} id="primary-navigation" aria-label="Main navigation">
          <NavLink onClick={() => setNavOpen(false)} to="/discover">Find parking</NavLink>
          {user && <NavLink onClick={() => setNavOpen(false)} to="/dashboard">Dashboard</NavLink>}
          {user?.role === 'admin' && <NavLink onClick={() => setNavOpen(false)} to="/admin">Operations</NavLink>}
        </nav>
        <div className="header-actions">
          {user ? (
            <>
              <Link className="account-link" to="/account" aria-label="Account settings">
                <span className="account-avatar" aria-hidden="true">{user.name.charAt(0).toUpperCase()}</span>
                <span>Account</span>
              </Link>
              <button className="button button-quiet button-small" onClick={signOut}>Sign out</button>
            </>
          ) : (
            <>
              <Link className="header-login" to="/login">Sign in</Link>
              <Link className="button button-primary button-small" to="/register">Create account</Link>
            </>
          )}
        </div>
      </header>
      <main className="main-content">{children}</main>
      <footer className="site-footer">
        <Link className="brand brand-footer" to="/">
          <span className="brand-mark" aria-hidden="true">P</span>
          <span>parkline<span className="brand-period">.</span></span>
        </Link>
        <p>Find your space. Make the city feel closer.</p>
        <span className="footer-note">Smart parking, made straightforward.</span>
      </footer>
    </div>
  )
}
