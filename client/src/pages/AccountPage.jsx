import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/auth'
import { api } from '../lib/api'
import { FacilityCard } from '../components/FacilityCard'

const emptyVehicle = { label: '', registrationNumber: '', vehicleType: 'car' }

export function AccountPage() {
  const { user, updateUser } = useAuth()
  const [name, setName] = useState(user?.name || '')
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' })
  const [vehicle, setVehicle] = useState(emptyVehicle)
  const [vehicles, setVehicles] = useState(user?.vehicles || [])
  const [favorites, setFavorites] = useState([])
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadAccount = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [profile, favoriteResult, notificationResult] = await Promise.all([
        api.get('/auth/me'),
        api.get('/auth/me/favorites'),
        api.get('/auth/me/notifications'),
      ])
      setName(profile.user.name)
      setVehicles(profile.user.vehicles || [])
      setFavorites(favoriteResult.favorites)
      setNotifications(notificationResult.notifications)
      updateUser(profile.user)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }, [updateUser])

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadAccount() }, 0)
    return () => window.clearTimeout(timer)
  }, [loadAccount])

  const runAction = async (action, message) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
      setNotice(message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const saveProfile = (event) => {
    event.preventDefault()
    return runAction(async () => {
      const result = await api.patch('/auth/me', { name })
      updateUser({ ...user, ...result.user })
      setName(result.user.name)
    }, 'Profile updated.')
  }

  const changePassword = (event) => {
    event.preventDefault()
    return runAction(async () => {
      await api.patch('/auth/me', passwords)
      setPasswords({ currentPassword: '', newPassword: '' })
    }, 'Password updated.')
  }

  const addVehicle = (event) => {
    event.preventDefault()
    return runAction(async () => {
      const result = await api.post('/auth/me/vehicles', vehicle)
      setVehicles(result.vehicles)
      updateUser({ ...user, vehicles: result.vehicles })
      setVehicle(emptyVehicle)
    }, 'Vehicle added.')
  }

  const removeVehicle = (vehicleId) => {
    if (!window.confirm('Remove this vehicle from your account?')) return
    return runAction(async () => {
      const result = await api.delete(`/auth/me/vehicles/${vehicleId}`)
      setVehicles(result.vehicles)
      updateUser({ ...user, vehicles: result.vehicles })
    }, 'Vehicle removed.')
  }

  const removeFavorite = (lotId) => runAction(async () => {
    await api.delete(`/auth/me/favorites/${lotId}`)
    setFavorites((current) => current.filter((lot) => lot._id !== lotId))
    updateUser({
      ...user,
      favoriteParkingLots: (user.favoriteParkingLots || []).filter((id) => String(id) !== lotId),
    })
  }, 'Saved location removed.')

  const markRead = (notificationId) => runAction(async () => {
    const result = await api.patch(`/auth/me/notifications/${notificationId}/read`, {})
    setNotifications((current) => current.map((item) => item._id === notificationId ? result.notification : item))
  }, 'Notification marked as read.')

  return (
    <section className="page-section account-page">
      <div className="page-heading">
        <p className="section-kicker">Account settings</p>
        <h1>Your details, your way.</h1>
        <p className="muted">Manage your profile, vehicles, saved facilities and booking updates.</p>
      </div>
      {error && <div className="form-alert" role="alert">{error}</div>}
      {notice && <div className="success-notice" role="status">{notice}</div>}
      {loading ? <div className="skeleton-line medium" role="status">Loading account details…</div> : (
        <div className="account-grid">
          <section className="dashboard-panel">
            <p className="section-kicker">Profile</p>
            <h2>Personal details</h2>
            <form className="form-stack account-form" onSubmit={saveProfile}>
              <label>Full name
                <input required minLength="2" maxLength="80" value={name}
                  onChange={(event) => setName(event.target.value)} />
              </label>
              <label>Email address
                <input value={user.email} readOnly aria-describedby="email-note" />
              </label>
              <small id="email-note" className="microcopy">Contact support to change your email address.</small>
              <button className="button button-primary" disabled={busy}>Save profile</button>
            </form>
          </section>

          <section className="dashboard-panel">
            <p className="section-kicker">Security</p>
            <h2>Change password</h2>
            <form className="form-stack account-form" onSubmit={changePassword}>
              <label>Current password
                <input type="password" autoComplete="current-password" required
                  value={passwords.currentPassword}
                  onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })} />
              </label>
              <label>New password
                <input type="password" autoComplete="new-password" minLength="8" required
                  value={passwords.newPassword}
                  onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })} />
              </label>
              <button className="button button-outline" disabled={busy}>Update password</button>
            </form>
          </section>

          <section className="dashboard-panel">
            <p className="section-kicker">Your vehicles</p>
            <h2>Vehicle details</h2>
            {vehicles.length ? (
              <ul className="account-list">
                {vehicles.map((item) => (
                  <li key={item._id}>
                    <span><strong>{item.label}</strong><small>{item.registrationNumber} · {item.vehicleType.toUpperCase()}</small></span>
                    <button className="text-button text-danger" type="button" disabled={busy}
                      onClick={() => removeVehicle(item._id)}>Remove</button>
                  </li>
                ))}
              </ul>
            ) : <p className="inline-empty">No vehicles saved yet. Add one for easier planning.</p>}
            <form className="form-stack account-form" onSubmit={addVehicle}>
              <label>Vehicle name<input required maxLength="40" value={vehicle.label}
                onChange={(event) => setVehicle({ ...vehicle, label: event.target.value })} /></label>
              <label>Registration number<input required maxLength="20" autoCapitalize="characters"
                value={vehicle.registrationNumber}
                onChange={(event) => setVehicle({ ...vehicle, registrationNumber: event.target.value })} /></label>
              <label>Vehicle type
                <select value={vehicle.vehicleType}
                  onChange={(event) => setVehicle({ ...vehicle, vehicleType: event.target.value })}>
                  <option value="car">Car</option><option value="bike">Motorcycle</option><option value="ev">Electric vehicle</option>
                </select>
              </label>
              <button className="button button-primary" disabled={busy}>Add vehicle</button>
            </form>
          </section>

          <section className="dashboard-panel">
            <div className="section-heading">
              <div><p className="section-kicker">Saved places</p><h2>Favorite facilities</h2></div>
              <Link className="text-link" to="/discover">Discover ↗</Link>
            </div>
            {favorites.length ? (
              <div className="account-favorites">
                {favorites.map((lot) => (
                  <div key={lot._id}>
                    <FacilityCard lot={lot} showFavoriteAction={false} />
                    <button className="text-button text-danger" type="button" disabled={busy}
                      onClick={() => removeFavorite(lot._id)}>Remove from saved</button>
                  </div>
                ))}
              </div>
            ) : <p className="inline-empty">Save a facility from the discovery list to see it here.</p>}
          </section>

          <section className="dashboard-panel account-notifications">
            <p className="section-kicker">Updates</p>
            <h2>Booking notifications</h2>
            {notifications.length ? (
              <ul className="account-list notification-list">
                {notifications.map((item) => (
                  <li className={item.readAt ? '' : 'notification-unread'} key={item._id}>
                    <span><strong>{item.title}</strong><small>{item.message} · {new Date(item.createdAt).toLocaleString()}</small></span>
                    {!item.readAt && <button className="text-button" type="button" disabled={busy}
                      onClick={() => markRead(item._id)}>Mark read</button>}
                  </li>
                ))}
              </ul>
            ) : <p className="inline-empty">Booking confirmations and updates will appear here.</p>}
          </section>
        </div>
      )}
    </section>
  )
}
