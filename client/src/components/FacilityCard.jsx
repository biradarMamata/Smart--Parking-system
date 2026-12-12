import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/auth'
import { api } from '../lib/api'

export function FacilityCard({ lot, showFavoriteAction = true }) {
  const { user, updateUser } = useAuth()
  const favoriteIds = (user?.favoriteParkingLots || []).map((id) => String(id))
  const isFavorite = favoriteIds.includes(lot._id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const rates = lot.hourlyRates
    ? Object.values(lot.hourlyRates).map((value) => Number(value)).filter(Number.isFinite)
    : []
  const startingRate = rates.length ? Math.min(...rates) : null

  const toggleFavorite = async () => {
    setBusy(true)
    setError('')
    try {
      if (isFavorite) {
        await api.delete(`/auth/me/favorites/${lot._id}`)
      } else {
        await api.post(`/auth/me/favorites/${lot._id}`, {})
      }
      const nextIds = isFavorite
        ? favoriteIds.filter((id) => id !== lot._id)
        : [...favoriteIds, lot._id]
      updateUser({ ...user, favoriteParkingLots: nextIds })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="facility-card">
      <div className="facility-card-top">
        <div className="facility-symbol" aria-hidden="true">P</div>
        <span className={`availability-pill ${lot.availableSlots ? '' : 'availability-none'}`}>
          <span />{lot.availableSlots ? `${lot.availableSlots} open` : 'No spaces in this window'}
        </span>
      </div>
      <div className="facility-content">
        <p className="section-kicker">Parking facility</p>
        <h3>{lot.name}</h3>
        <p className="facility-address">{lot.address}</p>
        {lot.isSampleData && <span className="sample-data-badge">Sample location</span>}
        {lot.accessibleParking && <span className="facility-accessible">Accessible parking</span>}
        {lot.amenities?.length > 0 && (
          <ul className="facility-amenities" aria-label="Facility amenities">
            {lot.amenities.slice(0, 3).map((amenity) => <li key={amenity}>{amenity}</li>)}
          </ul>
        )}
        {lot.description && <p className="facility-description">{lot.description}</p>}
      </div>
      <div className="facility-meta">
        <span><strong>{lot.availableSlots}</strong> available</span>
        <span><strong>{lot.totalSlots}</strong> matching spaces</span>
      </div>
      <div className="facility-footer">
        <span className="microcopy">{startingRate !== null ? `From ₹${startingRate}/hour` : 'Pricing configured at checkout'}</span>
        <Link className="text-link" to={`/book/${lot._id}`}>Check times <span aria-hidden="true">↗</span></Link>
      </div>
      {showFavoriteAction && user ? (
        <button
          type="button"
          className="favorite-toggle"
          aria-label={`${isFavorite ? 'Remove' : 'Save'} ${lot.name} ${isFavorite ? 'from' : 'to'} favorites`}
          aria-pressed={isFavorite}
          disabled={busy}
          onClick={toggleFavorite}
        >
          <span aria-hidden="true">{isFavorite ? '★' : '☆'}</span>
          {isFavorite ? 'Saved' : 'Save location'}
        </button>
      ) : showFavoriteAction ? (
        <Link className="favorite-toggle favorite-signin" to="/login">Sign in to save</Link>
      ) : null}
      {error && <p className="facility-card-error" role="alert">{error}</p>}
    </article>
  )
}
