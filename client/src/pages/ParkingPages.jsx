import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, localDateTimeValue, toIso } from '../lib/api'
import { useAuth } from '../context/auth'
import { FacilityCard } from '../components/FacilityCard'
import { ReceiptDialog } from '../components/ReceiptDialog'

function prettyDate(value) {
  if (!value) return '—'
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(new Date(value))
}

function ErrorNotice({ children }) {
  return children ? <div className="form-alert" role="alert">{children}</div> : null
}

function EmptyState({ title, text, action }) {
  return (
    <div className="empty-state">
      <span className="empty-icon" aria-hidden="true">⌖</span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  )
}

function FacilitySkeletons() {
  return (
    <div className="skeleton-grid" role="status" aria-label="Loading parking facilities">
      {[0, 1, 2].map((item) => (
        <div className="skeleton-card" key={item} aria-hidden="true">
          <div className="skeleton-block" />
          <div className="skeleton-line medium" />
          <div className="skeleton-line" />
          <div className="skeleton-line short" />
        </div>
      ))}
    </div>
  )
}

export function LandingPage() {
  const navigate = useNavigate()
  const [lots, setLots] = useState([])
  const [error, setError] = useState('')
  const [location, setLocation] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/parking/lots')
      .then(({ lots: results }) => setLots(results))
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false))
  }, [])

  const openCount = useMemo(() => lots.reduce((total, lot) => total + lot.availableSlots, 0), [lots])
  const search = (event) => {
    event.preventDefault()
    const query = new URLSearchParams()
    if (location.trim()) query.set('q', location.trim())
    navigate(`/discover${query.size ? `?${query}` : ''}`)
  }

  return (
    <>
      <section className="hero-section">
        <div className="hero-copy">
          <div className="eyebrow"><span className="live-dot" /> Parking that moves with you</div>
          <h1>Arrive calm.<br /><em>Park smarter.</em></h1>
          <p>Discover spaces around the city and reserve the right spot before you get there.</p>
          <form className="hero-search" onSubmit={search}>
            <label className="search-field">
              <span className="search-icon" aria-hidden="true">⌕</span>
              <span className="visually-hidden">Search by facility or address</span>
              <input value={location} onChange={(event) => setLocation(event.target.value)}
                placeholder="Where are you headed?" aria-label="Search by facility or address" />
            </label>
            <button type="submit" className="button button-primary">Explore spaces <span aria-hidden="true">↗</span></button>
          </form>
          <Link className="hero-secondary-link" to="/#how-it-works">Explore how it works <span aria-hidden="true">↓</span></Link>
          <div className="hero-note"><span aria-hidden="true">✓</span> Real availability. No guesswork.</div>
        </div>
        <div className="hero-visual" aria-label="Illustration of a vehicle arriving at a modern parking garage">
          <div className="visual-caption"><span className="visual-caption-dot" /> CITY PARKING / REIMAGINED</div>
          <div className="garage-scene" aria-hidden="true">
            <div className="garage-building">
              <div className="garage-roof"><span>PL / 01</span><span className="roof-light" /></div>
              <div className="garage-floor">
                <div className="garage-bay"><i /><i /></div>
                <div className="garage-bay"><i /><i /></div>
                <div className="garage-bay"><i /><i /></div>
                <div className="garage-road"><span>ENTRY</span><b>↓</b></div>
              </div>
            </div>
            <div className="scene-car"><span /><i /></div>
            <div className="scene-glow" />
          </div>
          <div className="visual-bottom">
            <span>YOUR CITY, LESS CIRCULAR</span>
            <span className="visual-coordinate">PARKLINE / CITY SYSTEM</span>
          </div>
          <div className="hero-availability">
            <span className="availability-orbit">↗</span>
            <span><strong>{loading ? '—' : openCount}</strong><small>spaces open now</small></span>
          </div>
        </div>
      </section>

      <section className="trust-strip" aria-label="Platform information">
        <div><strong>{loading ? '—' : lots.length}</strong><span>active facilities</span></div>
        <div><strong>{loading ? '—' : openCount}</strong><span>spaces currently available</span></div>
        <div><strong>Live</strong><span>availability checks</span></div>
        <p>Availability is calculated from active reservations.</p>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div><p className="section-kicker">Find your place</p><h2>Spaces worth arriving for.</h2></div>
          <Link className="text-link" to="/discover">All facilities <span aria-hidden="true">↗</span></Link>
        </div>
        <ErrorNotice>{error}</ErrorNotice>
        {loading ? <FacilitySkeletons /> : lots.length ? (
          <div className="facility-grid">
            {lots.slice(0, 3).map((lot) => <FacilityCard key={lot._id} lot={lot} />)}
          </div>
        ) : !error ? (
          <EmptyState title="Facilities will appear here" text="Once an administrator adds an active parking facility, you can discover its spaces here." />
        ) : null}
      </section>

      <section className="how-section" id="how-it-works">
        <div className="how-intro">
          <p className="section-kicker">A better way to park</p>
          <h2>Three steps.<br /><em>One less thing.</em></h2>
          <p>Find a real facility, choose a time that works, and arrive knowing your space is reserved.</p>
          <Link className="button button-outline" to="/discover">Find a space <span aria-hidden="true">↗</span></Link>
        </div>
        <div className="steps-list">
          {[
            ['01', 'Explore', 'Search facilities by name or address and check live slot availability.'],
            ['02', 'Choose', 'Pick your vehicle type, reservation window, and an available slot.'],
            ['03', 'Arrive', 'Keep your booking reference handy and head to your reserved space.'],
          ].map(([number, title, text]) => (
            <div className="step-row" key={number}>
              <span className="step-number">{number}</span>
              <div><h3>{title}</h3><p>{text}</p></div>
              <span className="step-arrow" aria-hidden="true">↗</span>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

export function DiscoverPage() {
  const [lots, setLots] = useState([])
  const [query, setQuery] = useState(() => new URLSearchParams(window.location.search).get('q') || '')
  const [vehicleType, setVehicleType] = useState('')
  const [initialRange] = useState(() => {
    const start = new Date(Date.now() + 60 * 60_000)
    start.setMinutes(0, 0, 0)
    return { start, end: new Date(start.getTime() + 60 * 60_000) }
  })
  const [startTime, setStartTime] = useState(() => localDateTimeValue(initialRange.start))
  const [endTime, setEndTime] = useState(() => localDateTimeValue(initialRange.end))
  const [availableOnly, setAvailableOnly] = useState(false)
  const [accessibleOnly, setAccessibleOnly] = useState(false)
  const [sortBy, setSortBy] = useState('name')
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')

  const search = async (event) => {
    event?.preventDefault()
    setBusy(true)
    setError('')
    try {
      const params = new URLSearchParams()
      if (query.trim()) params.set('q', query.trim())
      if (vehicleType) params.set('vehicleType', vehicleType)
      params.set('from', toIso(startTime))
      params.set('to', toIso(endTime))
      const suffix = params.toString() ? `?${params}` : ''
      const result = await api.get(`/parking/lots${suffix}`)
      setLots(result.lots)
    } catch (requestError) {
      setError(requestError.message)
      setLots([])
    } finally {
      setBusy(false)
    }
  }

  // The initial directory load intentionally uses the user's URL/search defaults once.
  useEffect(() => {
    let active = true
    const load = async () => {
      setBusy(true)
      setError('')
      try {
        const params = new URLSearchParams()
        if (query.trim()) params.set('q', query.trim())
        if (vehicleType) params.set('vehicleType', vehicleType)
        params.set('from', toIso(startTime))
        params.set('to', toIso(endTime))
        const suffix = params.toString() ? `?${params}` : ''
        const result = await api.get(`/parking/lots${suffix}`)
        if (active) setLots(result.lots)
      } catch (requestError) {
        if (active) {
          setError(requestError.message)
          setLots([])
        }
      } finally {
        if (active) setBusy(false)
      }
    }
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const visibleLots = useMemo(() => {
    const filtered = lots.filter((lot) => (!availableOnly || lot.availableSlots > 0)
      && (!accessibleOnly || lot.accessibleParking))
    return filtered.sort((first, second) => sortBy === 'availability'
      ? second.availableSlots - first.availableSlots || first.name.localeCompare(second.name)
      : first.name.localeCompare(second.name))
  }, [lots, availableOnly, accessibleOnly, sortBy])

  return (
    <section className="page-section">
      <div className="page-heading">
        <div><p className="section-kicker">Parking directory</p><h1>Find your space.</h1>
          <p className="muted">Live availability across active facilities.</p></div>
      </div>
      <form className="filter-bar" onSubmit={search}>
        <label className="filter-search">
          <span aria-hidden="true">⌕</span><span className="visually-hidden">Search facilities</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Facility or address" />
        </label>
        <label className="filter-select">Vehicle type
          <select value={vehicleType} onChange={(event) => setVehicleType(event.target.value)}>
            <option value="">All vehicle types</option><option value="car">Car</option>
            <option value="bike">Bike</option><option value="ev">Electric vehicle</option>
          </select>
        </label>
        <label className="filter-date">From
          <input type="datetime-local" value={startTime}
            onChange={(event) => setStartTime(event.target.value)} required />
        </label>
        <label className="filter-date">Until
          <input type="datetime-local" value={endTime}
            onChange={(event) => setEndTime(event.target.value)} required />
        </label>
        <label className="filter-select">Sort by
          <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
            <option value="name">Name</option><option value="availability">Availability</option>
          </select>
        </label>
        <button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Searching…' : 'Search spaces'}</button>
      </form>
      <div className="directory-toggles">
        <label><input type="checkbox" checked={availableOnly}
          onChange={(event) => setAvailableOnly(event.target.checked)} /> Available in this time window</label>
        <label><input type="checkbox" checked={accessibleOnly}
          onChange={(event) => setAccessibleOnly(event.target.checked)} /> Accessible parking</label>
      </div>
      <ErrorNotice>{error}</ErrorNotice>
      {busy ? <FacilitySkeletons /> : visibleLots.length ? (
        <div className="facility-grid facility-grid-results">{visibleLots.map((lot) => <FacilityCard key={lot._id} lot={lot} />)}</div>
      ) : !error && (
        <EmptyState title={lots.length ? 'No spaces match those filters' : 'No facilities found'}
          text={lots.length ? 'Try another time window or remove a filter.' : 'Try a different search, or check back when more parking locations are added.'} />
      )}
    </section>
  )
}

export function BookingPage() {
  const { lotId } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [lot, setLot] = useState(null)
  const [vehicleType, setVehicleType] = useState('car')
  const [startTime, setStartTime] = useState(() => {
    const start = new Date(Date.now() + 60 * 60_000)
    start.setMinutes(0, 0, 0)
    return localDateTimeValue(start)
  })
  const [endTime, setEndTime] = useState(() => {
    const start = new Date(Date.now() + 60 * 60_000)
    start.setMinutes(0, 0, 0)
    return localDateTimeValue(new Date(start.getTime() + 60 * 60_000))
  })
  const [slots, setSlots] = useState([])
  const [selectedSlot, setSelectedSlot] = useState(null)
  const [searched, setSearched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmed, setConfirmed] = useState(null)
  const [checkout, setCheckout] = useState(null)
  const [paymentMethod, setPaymentMethod] = useState('upi')
  const [showReceipt, setShowReceipt] = useState(false)

  useEffect(() => {
    api.get(`/parking/lots/${lotId}`)
      .then(({ lot: result }) => setLot(result))
      .catch((requestError) => setError(requestError.message))
  }, [lotId])

  const findSlots = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setSelectedSlot(null)
    try {
      const from = toIso(startTime)
      const to = toIso(endTime)
      const params = new URLSearchParams({ from, to, vehicleType })
      const result = await api.get(`/parking/lots/${lotId}/slots?${params}`)
      setSlots(result.slots)
      setSearched(true)
    } catch (requestError) {
      setError(requestError.message)
      setSlots([])
    } finally {
      setBusy(false)
    }
  }

  const confirmBooking = async () => {
    if (!selectedSlot) return
    setBusy(true)
    setError('')
    try {
      const result = await api.post('/bookings', {
        lotId,
        slotId: selectedSlot._id,
        vehicleType,
        startTime: toIso(startTime),
        endTime: toIso(endTime),
      })
      setCheckout(result.booking)
    } catch (requestError) {
      setError(requestError.message)
      setSelectedSlot(null)
      setSearched(false)
    } finally {
      setBusy(false)
    }
  }

  const completePayment = async (outcome = 'success') => {
    if (!checkout) return
    setBusy(true)
    setError('')
    try {
      const result = await api.post(`/bookings/${checkout._id}/payment`, {
        method: paymentMethod,
        outcome,
      })
      if (outcome === 'success' && result.booking?.status === 'confirmed') {
        setConfirmed({ ...result.booking, payment: result.payment })
        setCheckout(null)
      } else {
        setError(outcome === 'cancelled' ? 'Payment cancelled.' : 'Test payment failed. The reservation has been released.')
      }
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  if (confirmed) {
    return (
      <section className="confirmation-panel">
        <div className="confirmation-mark" aria-hidden="true">✓</div>
        <p className="section-kicker">Reservation confirmed</p>
        <h1>Your space is waiting.</h1>
        <p className="muted">Keep this reference for your arrival.</p>
        <div className="reference-code">{confirmed.bookingReference}</div>
        <div className="confirmation-details">
          <span>{confirmed.parkingSlot?.parkingLot?.name || lot?.name}</span>
          <span>Slot {confirmed.parkingSlot?.slotNumber}</span>
          <span>{prettyDate(confirmed.startTime)} – {prettyDate(confirmed.endTime)}</span>
        </div>
        <button className="button button-outline" onClick={() => setShowReceipt(true)}>View receipt</button>
        <button className="button button-primary" onClick={() => navigate('/dashboard')}>View my bookings <span aria-hidden="true">↗</span></button>
        {showReceipt && <ReceiptDialog booking={confirmed} onClose={() => setShowReceipt(false)} />}
      </section>
    )
  }

  if (checkout) {
    const durationMs = new Date(checkout.endTime).getTime() - new Date(checkout.startTime).getTime()
    const durationHours = Math.max(1, Math.ceil(durationMs / 3_600_000))
    return (
      <section className="checkout-layout">
        <div className="checkout-main">
          <button type="button" className="back-link" onClick={() => setCheckout(null)}>← Back to reservation</button>
          <p className="section-kicker">Secure checkout</p>
          <h1>Review &amp; pay.</h1>
          <div className="test-payment-banner">TEST PAYMENT — NO REAL MONEY IS CHARGED.</div>
          <ErrorNotice>{error}</ErrorNotice>
          <div className="payment-method-grid" role="radiogroup" aria-label="Simulated payment method">
            {[['upi', 'UPI', 'Instant transfer'], ['card', 'Debit / Credit Card', 'Test card only'], ['wallet', 'Wallet', 'Simulated wallet']].map(([value, title, subtitle]) => (
              <button type="button" key={value} role="radio" aria-checked={paymentMethod === value}
                className={`payment-method ${paymentMethod === value ? 'payment-method-selected' : ''}`}
                onClick={() => setPaymentMethod(value)}>
                <strong>{title}</strong><span>{subtitle}</span>
              </button>
            ))}
          </div>
        </div>
        <aside className="booking-summary">
          <p className="section-kicker">Booking summary</p>
          <h2>{lot?.name || 'Parking facility'}</h2>
          <div className="summary-line"><span>Slot</span><strong>{checkout.parkingSlot?.slotNumber || selectedSlot?.slotNumber}</strong></div>
          <div className="summary-line"><span>Vehicle</span><strong>{vehicleType}</strong></div>
          <div className="summary-line"><span>Entry</span><strong>{prettyDate(checkout.startTime)}</strong></div>
          <div className="summary-line"><span>Exit</span><strong>{prettyDate(checkout.endTime)}</strong></div>
          <div className="summary-line"><span>Duration</span><strong>{durationHours} hr</strong></div>
          <div className="summary-rule" />
          <div className="summary-total"><span>Total</span><strong>₹{Number(checkout.amount || 0).toFixed(2)}</strong></div>
          <button type="button" className="button button-primary button-wide" disabled={busy}
            onClick={() => completePayment('success')}>{busy ? 'Processing…' : 'Simulate successful payment'}</button>
          <button type="button" className="button button-outline button-wide" disabled={busy}
            onClick={() => completePayment('failed')}>Simulate failed payment</button>
          <button type="button" className="text-button text-danger" disabled={busy}
            onClick={() => completePayment('cancelled')}>Cancel payment</button>
        </aside>
      </section>
    )
  }

  return (
    <section className="booking-layout">
      <div className="booking-main">
        <Link className="back-link" to="/discover">← Back to facilities</Link>
        <p className="section-kicker">Reserve a space</p>
        <h1>{lot?.name || 'Loading facility…'}</h1>
        {lot && <p className="muted">{lot.address}</p>}
        <ErrorNotice>{error}</ErrorNotice>
        <form className="booking-controls" onSubmit={findSlots}>
          <label>Vehicle
            <select value={vehicleType} onChange={(event) => setVehicleType(event.target.value)}>
              <option value="car">Car</option><option value="bike">Bike</option><option value="ev">Electric vehicle</option>
            </select>
          </label>
          <label>Arrive
            <input type="datetime-local" value={startTime} min={localDateTimeValue(new Date())}
              onChange={(event) => { setStartTime(event.target.value); setSearched(false); setSelectedSlot(null) }} required />
          </label>
          <label>Leave
            <input type="datetime-local" value={endTime} min={startTime}
              onChange={(event) => { setEndTime(event.target.value); setSearched(false); setSelectedSlot(null) }} required />
          </label>
          <button type="submit" className="button button-primary" disabled={busy}>{busy ? 'Checking…' : 'Check spaces'} <span aria-hidden="true">↗</span></button>
        </form>

        <div className="slot-section">
          <div className="section-heading">
            <div><p className="section-kicker">Choose a slot</p><h2>Available spaces</h2></div>
            {searched && <span className="muted">{slots.filter((slot) => slot.available).length} available</span>}
          </div>
          {searched && slots.length ? (
            <>
              <div className="slot-legend" aria-label="Slot status legend">
                <span><i className="legend-available" />Available</span><span><i className="legend-selected" />Selected</span><span><i className="legend-unavailable" />Reserved</span>
              </div>
              <div className="slot-grid slot-grid-3d" role="group" aria-label="Interactive parking layout">
                {slots.map((slot) => (
                  <button type="button" key={slot._id}
                    className={`slot-tile ${slot.available ? 'slot-available' : 'slot-unavailable'} ${selectedSlot?._id === slot._id ? 'slot-selected' : ''}`}
                    disabled={!slot.available}
                    aria-pressed={selectedSlot?._id === slot._id}
                    aria-label={`Slot ${slot.slotNumber}, ${slot.vehicleType}, ${slot.available ? 'available' : 'reserved'}`}
                    onClick={() => setSelectedSlot(slot)}>
                    <span>{slot.slotNumber}</span><small>{slot.vehicleType.toUpperCase()}</small>
                  </button>
                ))}
              </div>
              {!slots.some((slot) => slot.available) && <p className="inline-empty">No suitable slots are open for this time. Try a different window.</p>}
            </>
          ) : searched ? (
            <p className="inline-empty">No active slots match this vehicle type.</p>
          ) : (
            <div className="slot-placeholder"><span aria-hidden="true">⌖</span><p>Choose your time window to see live slot availability.</p></div>
          )}
        </div>
      </div>
      <aside className="booking-summary">
        <p className="section-kicker">Your reservation</p>
        <h2>Review details</h2>
        <div className="summary-rule" />
        <div className="summary-line"><span>Facility</span><strong>{lot?.name || '—'}</strong></div>
        <div className="summary-line"><span>Vehicle</span><strong>{vehicleType === 'ev' ? 'Electric vehicle' : vehicleType}</strong></div>
        <div className="summary-line"><span>From</span><strong>{prettyDate(startTime)}</strong></div>
        <div className="summary-line"><span>Until</span><strong>{prettyDate(endTime)}</strong></div>
        <div className="summary-line"><span>Selected slot</span><strong>{selectedSlot?.slotNumber || 'Choose a slot'}</strong></div>
        <div className="summary-rule" />
        <div className="summary-total"><span>Price</span><strong>Calculated securely</strong></div>
        <p className="microcopy">The final hourly charge is calculated by the backend before test payment.</p>
        <button className="button button-primary button-wide" disabled={!selectedSlot || busy} onClick={confirmBooking}>
          {busy ? 'Creating hold…' : 'Continue to checkout'} <span aria-hidden="true">↗</span>
        </button>
        <p className="summary-note">Booking as {user?.name}. You can cancel before your reservation starts.</p>
      </aside>
    </section>
  )
}

export function DashboardPage() {
  const { user } = useAuth()
  const [bookings, setBookings] = useState([])
  const [lots, setLots] = useState([])
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [historyFilter, setHistoryFilter] = useState('all')
  const [receiptBooking, setReceiptBooking] = useState(null)

  const refresh = async () => {
    setBusy(true)
    setError('')
    try {
      const [bookingResult, lotResult] = await Promise.all([
        api.get('/bookings'),
        api.get('/parking/lots'),
      ])
      setBookings(bookingResult.bookings)
      setLots(lotResult.lots.slice(0, 2))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh() }, 0)
    return () => window.clearTimeout(timer)
  }, [])

  const upcoming = bookings
    .filter((booking) => booking.status === 'confirmed' && new Date(booking.endTime) > new Date())
    .sort((a, b) => new Date(a.startTime) - new Date(b.startTime))

  const cancelBooking = async (id) => {
    if (!window.confirm('Cancel this reservation?')) return
    setNotice('')
    setError('')
    try {
      await api.patch(`/bookings/${id}/cancel`, {})
      setNotice('Reservation cancelled.')
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const visibleBookings = bookings.filter((booking) => historyFilter === 'all' || booking.status === historyFilter)

  return (
    <section className="page-section">
      <div className="dashboard-welcome">
        <div><p className="section-kicker">Your Parkline</p><h1>Good to see you, {user.name.split(' ')[0]}.</h1>
          <p className="muted">Your parking plans, all in one place.</p></div>
        <div className="dashboard-actions">
          <button className="button button-outline" onClick={refresh} disabled={busy}>Refresh</button>
          <Link className="button button-outline" to="/account">Account settings</Link>
          <Link className="button button-primary" to="/discover">Find a space <span aria-hidden="true">↗</span></Link>
        </div>
      </div>
      <ErrorNotice>{error}</ErrorNotice>
      {notice && <div className="success-notice" role="status">{notice}</div>}
      <div className="dashboard-grid">
        <section className="dashboard-panel upcoming-panel">
          <div className="section-heading"><div><p className="section-kicker">Coming up</p><h2>Next reservation</h2></div><span className="panel-index">01</span></div>
          {busy ? <div className="skeleton-line medium" role="status" aria-label="Loading reservations" /> : upcoming.length ? (
            <div className="upcoming-details">
              <div className="upcoming-date"><strong>{new Intl.DateTimeFormat(undefined, { day: '2-digit' }).format(new Date(upcoming[0].startTime))}</strong>
                <span>{new Intl.DateTimeFormat(undefined, { month: 'short' }).format(new Date(upcoming[0].startTime)).toUpperCase()}</span></div>
              <div className="upcoming-info">
                <span className="status-tag status-confirmed">Confirmed</span>
                <h3>{upcoming[0].parkingSlot?.parkingLot?.name || 'Parking facility'}</h3>
                <p>{prettyDate(upcoming[0].startTime)} – {prettyDate(upcoming[0].endTime)}</p>
                <p>Space {upcoming[0].parkingSlot?.slotNumber} · Ref. {upcoming[0].bookingReference}</p>
                <div className="booking-action-row">
                  <button className="text-button" onClick={() => setReceiptBooking(upcoming[0])}>View receipt</button>
                  <button className="text-button text-danger" onClick={() => cancelBooking(upcoming[0]._id)}>Cancel reservation</button>
                </div>
              </div>
            </div>
          ) : !error ? (
            <EmptyState title="Nothing booked yet" text="Your upcoming confirmed reservations will show here." action={<Link className="text-link" to="/discover">Explore spaces ↗</Link>} />
          ) : null}
        </section>
        <section className="dashboard-panel activity-panel">
          <div className="section-heading">
            <div><p className="section-kicker">Your activity</p><h2>Booking history</h2></div>
            <label className="history-filter">Status
              <select value={historyFilter} onChange={(event) => setHistoryFilter(event.target.value)}>
                <option value="all">All</option><option value="confirmed">Confirmed</option>
                <option value="cancelled">Cancelled</option><option value="completed">Completed</option>
              </select>
            </label>
          </div>
          {busy ? <div className="skeleton-line medium" role="status" aria-label="Loading booking history" /> : visibleBookings.length ? (
            <div className="booking-list">
              {visibleBookings.slice(0, 8).map((booking) => (
                <div className="booking-row" key={booking._id}>
                  <div className="booking-row-mark" aria-hidden="true">P</div>
                  <div className="booking-row-main"><strong>{booking.parkingSlot?.parkingLot?.name || 'Parking facility'}</strong>
                    <span>{prettyDate(booking.startTime)} · Space {booking.parkingSlot?.slotNumber} · Ref. {booking.bookingReference}</span>
                  </div>
                  <div className="booking-row-actions">
                    <span className={`status-tag status-${booking.status}`}>{booking.status}</span>
                    <button className="text-button" onClick={() => setReceiptBooking(booking)}>Receipt</button>
                  </div>
                </div>
              ))}
            </div>
          ) : !error && <p className="inline-empty">Your bookings will appear here once you make one.</p>}
        </section>
      </div>
      <section className="section-block dashboard-facilities">
        <div className="section-heading"><div><p className="section-kicker">Around the city</p><h2>Spaces available now.</h2></div><Link className="text-link" to="/discover">See all <span aria-hidden="true">↗</span></Link></div>
        {busy ? <FacilitySkeletons /> : lots.length ? (
          <div className="facility-grid">{lots.map((lot) => <FacilityCard key={lot._id} lot={lot} />)}</div>
        ) : !error ? <p className="inline-empty">No active facilities are available right now.</p> : null}
      </section>
      {receiptBooking && <ReceiptDialog booking={receiptBooking} onClose={() => setReceiptBooking(null)} />}
    </section>
  )
}
