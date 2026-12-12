import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from '../context/auth'

const initialFacility = {
  name: '', address: '', description: '', totalSlots: '8', vehicleType: 'car',
  amenities: '', accessibleParking: false, operatingHours: '24 hours',
  hourlyRates: { car: '40', bike: '20', ev: '50' },
}

function downloadCsv(filename, headers, rows) {
  const escapeCell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`
  const csv = [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\r\n')
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function AdminError({ error }) {
  return error ? <div className="form-alert" role="alert">{error}</div> : null
}

export function AdminPage() {
  const { user: currentUser } = useAuth()
  const [lots, setLots] = useState([])
  const [bookings, setBookings] = useState([])
  const [users, setUsers] = useState([])
  const [usersTotal, setUsersTotal] = useState(0)
  const [payments, setPayments] = useState([])
  const [usersPage, setUsersPage] = useState(1)
  const [userQuery, setUserQuery] = useState('')
  const [bookingQuery, setBookingQuery] = useState('')
  const [bookingStatus, setBookingStatus] = useState('all')
  const [facility, setFacility] = useState(initialFacility)
  const [slotForms, setSlotForms] = useState({})
  const [lotEdits, setLotEdits] = useState({})
  const [slotEdits, setSlotEdits] = useState({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const fetchUsers = useCallback(async (query = '', page = 1, append = false) => {
    const params = new URLSearchParams({ page: String(page), limit: '100' })
    if (query.trim()) params.set('q', query.trim())
    const result = await api.get(`/admin/users?${params}`)
    setUsers((current) => append ? [...current, ...result.users] : result.users)
    setUsersTotal(result.total)
    setUsersPage(page)
  }, [])

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [lotResult, bookingResult, userResult, paymentResult] = await Promise.all([
        api.get('/parking/admin/lots'),
        api.get('/bookings/admin/all'),
        api.get('/admin/users?page=1&limit=100'),
        api.get('/admin/payments'),
      ])
      setLots(lotResult.lots)
      setBookings(bookingResult.bookings)
      setUsers(userResult.users)
      setUsersTotal(userResult.total)
      setPayments(paymentResult.payments)
      setUsersPage(1)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadData() }, 0)
    return () => window.clearTimeout(timer)
  }, [loadData])

  const runAction = async (action, successMessage) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
      setNotice(successMessage)
      await loadData()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const createFacility = async (event) => {
    event.preventDefault()
    await runAction(async () => {
      await api.post('/parking/lots', {
        ...facility,
        amenities: facility.amenities.split(',').map((item) => item.trim()).filter(Boolean),
        totalSlots: Number(facility.totalSlots),
        operatingHours: facility.operatingHours,
        hourlyRates: Object.fromEntries(
          Object.entries(facility.hourlyRates).map(([type, value]) => [type, Number(value)])
        ),
      })
      setFacility({ ...initialFacility })
    }, 'Facility created. Add its parking spaces below.')
  }

  const addSlot = async (event, lotId) => {
    event.preventDefault()
    const form = slotForms[lotId] || { slotNumber: '', vehicleType: 'car' }
    await runAction(async () => {
      await api.post(`/parking/lots/${lotId}/slots`, form)
      setSlotForms((current) => ({ ...current, [lotId]: { slotNumber: '', vehicleType: 'car' } }))
    }, 'Parking space added.')
  }

  const deactivateSlot = (slotId) => {
    if (!window.confirm('Deactivate this parking space? Existing reservations are preserved.')) return
    return runAction(() => api.delete(`/parking/slots/${slotId}`), 'Parking space deactivated.')
  }

  const toggleSlot = (slot) => {
    if (slot.isActive) return deactivateSlot(slot._id)
    return runAction(
      () => api.patch(`/parking/slots/${slot._id}`, { isActive: true }),
      'Parking space reactivated.'
    )
  }

  const toggleLot = (lot) => {
    if (!lot.isActive) {
      return runAction(
        () => api.patch(`/parking/lots/${lot._id}`, { isActive: true }),
        'Facility reactivated.'
      )
    }
    if (!window.confirm('Deactivate this facility? It will no longer be bookable.')) return
    return runAction(() => api.delete(`/parking/lots/${lot._id}`), 'Facility deactivated.')
  }

  const editLot = async (event, lotId) => {
    event.preventDefault()
    const edit = lotEdits[lotId]
    if (!edit) return
    await runAction(
      () => api.patch(`/parking/lots/${lotId}`, {
        name: edit.name,
        address: edit.address,
        description: edit.description,
        amenities: edit.amenities.split(',').map((item) => item.trim()).filter(Boolean),
        accessibleParking: edit.accessibleParking,
        operatingHours: edit.operatingHours,
        hourlyRates: Object.fromEntries(
          Object.entries(edit.hourlyRates || {}).map(([type, value]) => [type, Number(value)])
        ),
      }),
      'Facility details updated.'
    )
    setLotEdits((current) => Object.fromEntries(Object.entries(current).filter(([id]) => id !== lotId)))
  }

  const editSlot = async (event, slotId) => {
    event.preventDefault()
    const edit = slotEdits[slotId]
    if (!edit) return
    await runAction(
      () => api.patch(`/parking/slots/${slotId}`, {
        slotNumber: edit.slotNumber,
        vehicleType: edit.vehicleType,
      }),
      'Parking space updated.'
    )
    setSlotEdits((current) => Object.fromEntries(Object.entries(current).filter(([id]) => id !== slotId)))
  }

  const updateBooking = (bookingId, status) => {
    if (status === 'cancelled' && !window.confirm('Cancel this reservation?')) return
    return runAction(() => api.patch(`/bookings/${bookingId}/status`, { status }), `Booking marked ${status}.`)
  }

  const changeUserRole = (target) => {
    const role = target.role === 'admin' ? 'user' : 'admin'
    if (!window.confirm(`${role === 'admin' ? 'Grant' : 'Remove'} administrator access for ${target.email}?`)) return
    return runAction(
      () => api.patch(`/admin/users/${target._id}/role`, { role }),
      `Role updated for ${target.email}.`
    )
  }

  const searchUsers = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await fetchUsers(userQuery)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const exportBookings = () => {
    const rows = visibleBookings.map((booking) => [
      booking.bookingReference,
      booking.user?.name,
      booking.user?.email,
      booking.parkingSlot?.parkingLot?.name,
      booking.parkingSlot?.slotNumber,
      new Date(booking.startTime).toISOString(),
      new Date(booking.endTime).toISOString(),
      booking.status,
    ])
    downloadCsv('parkline-bookings.csv',
      ['Reference', 'Customer', 'Email', 'Facility', 'Space', 'Start time', 'End time', 'Status'],
      rows)
  }

  const activeLots = lots.filter((lot) => lot.isActive)
  const spaceCount = activeLots.reduce(
    (total, lot) => total + lot.slots.filter((slot) => slot.isActive).length,
    0
  )
  const availableNow = activeLots.reduce(
    (total, lot) => total + lot.slots.filter((slot) => slot.isActive && slot.available).length,
    0
  )
  const visibleBookings = bookings.filter((booking) => {
    const matchesStatus = bookingStatus === 'all' || booking.status === bookingStatus
    const searchText = `${booking.user?.name || ''} ${booking.user?.email || ''} ${booking.parkingSlot?.parkingLot?.name || ''} ${booking.bookingReference || ''}`.toLowerCase()
    return matchesStatus && searchText.includes(bookingQuery.trim().toLowerCase())
  })

  return (
    <section className="page-section admin-page">
      <div className="admin-layout">
        <nav className="admin-sidebar" aria-label="Administration sections">
          <p className="admin-sidebar-label">Workspace</p>
          <a href="#admin-overview">Overview</a>
          <a href="#admin-facilities">Facilities &amp; slots</a>
          <a href="#admin-bookings">Reservations</a>
          <a href="#admin-payments">Payments</a>
          <a href="#admin-users">User access</a>
          <button type="button" className="admin-refresh" onClick={loadData} disabled={loading}>Refresh data ↻</button>
        </nav>
        <div className="admin-content">
          <div className="dashboard-welcome admin-welcome" id="admin-overview">
            <div><p className="section-kicker">Operations / Admin</p><h1>Keep the city moving.</h1>
              <p className="muted">Manage live facilities, spaces, reservations and access.</p></div>
          </div>
          <AdminError error={error} />
          {notice && <div className="success-notice" role="status">{notice}</div>}

          <div className="admin-stats">
            <div><span>Active facilities</span><strong>{activeLots.length}</strong><small>Currently listed</small></div>
            <div><span>Available now</span><strong>{availableNow}</strong><small>Of {spaceCount} active spaces</small></div>
            <div><span>Reserved now</span><strong>{spaceCount - availableNow}</strong><small>Current availability window</small></div>
          </div>

          <div className="admin-columns" id="admin-facilities">
        <section className="admin-panel">
          <div className="section-heading"><div><p className="section-kicker">Facility setup</p><h2>Add a facility</h2></div><span className="panel-index">01</span></div>
          <form className="form-stack admin-form" onSubmit={createFacility}>
            <label>Facility name<input required maxLength="100" value={facility.name}
              onChange={(event) => setFacility({ ...facility, name: event.target.value })} /></label>
            <label>Street address<input required maxLength="200" value={facility.address}
              onChange={(event) => setFacility({ ...facility, address: event.target.value })} /></label>
            <label>Description <span className="optional-label">Optional</span>
              <textarea rows="3" maxLength="500" value={facility.description}
                onChange={(event) => setFacility({ ...facility, description: event.target.value })} /></label>
            <label>Initial space count<input type="number" min="1" max="250" required value={facility.totalSlots}
              onChange={(event) => setFacility({ ...facility, totalSlots: event.target.value })} /></label>
            <label>Default vehicle type
              <select value={facility.vehicleType} onChange={(event) => setFacility({ ...facility, vehicleType: event.target.value })}>
                <option value="car">Car</option><option value="bike">Bike</option><option value="ev">Electric vehicle</option>
              </select>
            </label>
            <label>Amenities <span className="optional-label">Comma separated</span>
              <input maxLength="400" value={facility.amenities}
                onChange={(event) => setFacility({ ...facility, amenities: event.target.value })} />
            </label>
            <label>Operating hours
              <input maxLength="100" value={facility.operatingHours}
                onChange={(event) => setFacility({ ...facility, operatingHours: event.target.value })} />
            </label>
            <div className="admin-rate-grid">
              {Object.entries(facility.hourlyRates).map(([type, value]) => (
                <label key={type}>{type.toUpperCase()} hourly (INR)
                  <input type="number" min="0" step="1" value={value}
                    onChange={(event) => setFacility((current) => ({
                      ...current,
                      hourlyRates: { ...current.hourlyRates, [type]: event.target.value },
                    }))} />
                </label>
              ))}
            </div>
            <label className="checkbox-field">
              <input type="checkbox" checked={facility.accessibleParking}
                onChange={(event) => setFacility({ ...facility, accessibleParking: event.target.checked })} />
              Accessible parking is available
            </label>
            <p className="microcopy">Creates the facility and its initial bookable spaces. You can add other vehicle types below.</p>
            <button type="submit" className="button button-primary" disabled={busy}>Create facility <span aria-hidden="true">↗</span></button>
          </form>
        </section>

        <section className="admin-panel facility-management">
          <div className="section-heading"><div><p className="section-kicker">Live inventory</p><h2>Facility &amp; space manager</h2></div><span className="panel-index">02</span></div>
          {loading ? <p className="muted">Loading facility data…</p> : lots.length ? (
            <div className="admin-facility-list">
              {lots.map((lot) => (
                <article className={`admin-facility ${lot.isActive ? '' : 'admin-facility-inactive'}`} key={lot._id}>
                  <div className="admin-facility-heading">
                    <div><h3>{lot.name}</h3><p>{lot.address}</p>
                      {!lot.isActive && <span className="inventory-inactive-tag">Inactive facility</span>}
                      {lot.isSampleData && <span className="sample-data-badge">Sample data</span>}
                    </div>
                    <div className="admin-row-actions">
                      <button className="text-button" onClick={() => setLotEdits((current) => ({
                        ...current,
                        [lot._id]: lotEdits[lot._id] || {
                          name: lot.name,
                          address: lot.address,
                          description: lot.description || '',
                          amenities: (lot.amenities || []).join(', '),
                          accessibleParking: lot.accessibleParking || false,
                          operatingHours: lot.operatingHours || '24 hours',
                          hourlyRates: lot.hourlyRates
                            ? Object.fromEntries(Object.entries(lot.hourlyRates).map(([type, value]) => [type, String(value)]))
                            : { car: '40', bike: '20', ev: '50' },
                        },
                      }))} disabled={busy}>Edit</button>
                      <button className={lot.isActive ? 'text-button text-danger' : 'text-button'}
                        onClick={() => toggleLot(lot)} disabled={busy}>
                        {lot.isActive ? 'Deactivate' : 'Reactivate'}
                      </button>
                    </div>
                  </div>
                  <p className="facility-live-summary">
                    {lot.slots.filter((slot) => slot.isActive && slot.available).length} available now
                    {' · '}{lot.slots.filter((slot) => slot.isActive).length} active spaces
                    {lot.accessibleParking ? ' · Accessible parking' : ''}
                  </p>
                  {lotEdits[lot._id] && (
                    <form className="admin-edit-form" onSubmit={(event) => editLot(event, lot._id)}>
                      <label>Facility name<input required value={lotEdits[lot._id].name}
                        onChange={(event) => setLotEdits((current) => ({
                          ...current,
                          [lot._id]: { ...current[lot._id], name: event.target.value },
                        }))} /></label>
                      <label>Address<input required value={lotEdits[lot._id].address}
                        onChange={(event) => setLotEdits((current) => ({
                          ...current,
                          [lot._id]: { ...current[lot._id], address: event.target.value },
                        }))} /></label>
                      <label>Description<textarea rows="2" value={lotEdits[lot._id].description}
                        onChange={(event) => setLotEdits((current) => ({
                          ...current,
                          [lot._id]: { ...current[lot._id], description: event.target.value },
                        }))} /></label>
                      <label>Amenities<input value={lotEdits[lot._id].amenities}
                        onChange={(event) => setLotEdits((current) => ({
                          ...current,
                          [lot._id]: { ...current[lot._id], amenities: event.target.value },
                        }))} /></label>
                      <label>Operating hours<input value={lotEdits[lot._id].operatingHours}
                        onChange={(event) => setLotEdits((current) => ({
                          ...current,
                          [lot._id]: { ...current[lot._id], operatingHours: event.target.value },
                        }))} /></label>
                      <div className="admin-rate-grid">
                        {Object.entries(lotEdits[lot._id].hourlyRates || {}).map(([type, value]) => (
                          <label key={type}>{type.toUpperCase()} hourly (INR)
                            <input type="number" min="0" step="1" value={value}
                              onChange={(event) => setLotEdits((current) => ({
                                ...current,
                                [lot._id]: {
                                  ...current[lot._id],
                                  hourlyRates: { ...current[lot._id].hourlyRates, [type]: event.target.value },
                                },
                              }))} />
                          </label>
                        ))}
                      </div>
                      <label className="checkbox-field">
                        <input type="checkbox" checked={lotEdits[lot._id].accessibleParking}
                          onChange={(event) => setLotEdits((current) => ({
                            ...current,
                            [lot._id]: { ...current[lot._id], accessibleParking: event.target.checked },
                          }))} />
                        Accessible parking
                      </label>
                      <button className="button button-outline button-small" type="submit" disabled={busy}>Save facility</button>
                    </form>
                  )}
                  <div className="admin-slot-list">
                    {lot.slots.map((slot) => (
                      <div key={slot._id}>
                        <div className="admin-slot">
                          <span className="slot-chip">{slot.slotNumber}</span>
                          <span>{slot.vehicleType}</span>
                          <span className={`slot-live-state ${slot.isActive ? '' : 'slot-inactive-state'}`}>
                            {!lot.isActive ? 'Facility inactive' : !slot.isActive ? 'Inactive' : slot.available ? 'Available' : 'Reserved'}
                          </span>
                          <div className="admin-row-actions">
                            <button className="text-button" onClick={() => setSlotEdits((current) => ({
                              ...current,
                              [slot._id]: slotEdits[slot._id] || { slotNumber: slot.slotNumber, vehicleType: slot.vehicleType },
                            }))} disabled={busy}>Edit</button>
                            <button className={slot.isActive ? 'text-button text-danger' : 'text-button'}
                              onClick={() => toggleSlot(slot)} disabled={busy}>
                              {slot.isActive ? 'Deactivate' : 'Reactivate'}
                            </button>
                          </div>
                        </div>
                        {slotEdits[slot._id] && (
                          <form className="admin-slot-edit" onSubmit={(event) => editSlot(event, slot._id)}>
                            <input required value={slotEdits[slot._id].slotNumber}
                              onChange={(event) => setSlotEdits((current) => ({
                                ...current,
                                [slot._id]: { ...current[slot._id], slotNumber: event.target.value },
                              }))} />
                            <select value={slotEdits[slot._id].vehicleType}
                              onChange={(event) => setSlotEdits((current) => ({
                                ...current,
                                [slot._id]: { ...current[slot._id], vehicleType: event.target.value },
                              }))}>
                              <option value="car">Car</option><option value="bike">Bike</option><option value="ev">EV</option>
                            </select>
                            <button className="button button-outline button-small" type="submit" disabled={busy}>Save</button>
                          </form>
                        )}
                      </div>
                    ))}
                    {!lot.slots.length && <p className="inline-empty">No active bookable spaces yet.</p>}
                  </div>
                  {lot.isActive ? (
                    <form className="add-slot-form" onSubmit={(event) => addSlot(event, lot._id)}>
                      <label><span className="visually-hidden">Space ID</span>
                        <input required placeholder="Space ID (e.g. A-01)" value={slotForms[lot._id]?.slotNumber || ''}
                          onChange={(event) => setSlotForms((current) => ({
                            ...current,
                            [lot._id]: { ...(current[lot._id] || { vehicleType: 'car' }), slotNumber: event.target.value },
                          }))} />
                      </label>
                      <label><span className="visually-hidden">Vehicle type</span>
                        <select value={slotForms[lot._id]?.vehicleType || 'car'}
                          onChange={(event) => setSlotForms((current) => ({
                            ...current,
                            [lot._id]: { ...(current[lot._id] || { slotNumber: '' }), vehicleType: event.target.value },
                          }))}>
                          <option value="car">Car</option><option value="bike">Bike</option><option value="ev">EV</option>
                        </select>
                      </label>
                      <button type="submit" className="button button-outline button-small" disabled={busy}>Add space +</button>
                    </form>
                  ) : <p className="inline-empty">Reactivate this facility before adding more spaces.</p>}
                </article>
              ))}
            </div>
          ) : <p className="inline-empty">No active facilities. Create one to begin managing spaces.</p>}
        </section>
      </div>

          <section className="admin-panel admin-bookings" id="admin-bookings">
            <div className="section-heading">
              <div><p className="section-kicker">Reservations</p><h2>Booking management</h2></div>
              <button type="button" className="button button-outline button-small" disabled={!visibleBookings.length}
                onClick={exportBookings}>Export filtered CSV</button>
            </div>
            <div className="admin-filter-row">
              <label>Search bookings
                <input type="search" value={bookingQuery} placeholder="Reference, customer or facility"
                  onChange={(event) => setBookingQuery(event.target.value)} />
              </label>
              <label>Status
                <select value={bookingStatus} onChange={(event) => setBookingStatus(event.target.value)}>
                  <option value="all">All statuses</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="checked_in">Checked in</option>
                  <option value="checked_out">Checked out</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="completed">Completed</option>
                </select>
              </label>
              <span className="microcopy">{visibleBookings.length} of {bookings.length} reservations</span>
            </div>
            {loading ? <p className="muted">Loading bookings…</p> : visibleBookings.length ? (
              <div className="admin-booking-table">
                <div className="admin-table-head"><span>Customer</span><span>Facility / space</span><span>Time window</span><span>Status</span><span>Action</span></div>
                {visibleBookings.map((booking) => (
                  <div className="admin-table-row" key={booking._id}>
                    <span><strong>{booking.user?.name || 'Unknown user'}</strong><small>{booking.user?.email}</small></span>
                    <span>{booking.parkingSlot?.parkingLot?.name || 'Inactive facility'}<small>Space {booking.parkingSlot?.slotNumber}</small></span>
                    <span>{new Date(booking.startTime).toLocaleString()}<small>until {new Date(booking.endTime).toLocaleString()}</small></span>
                    <span className={`status-tag status-${booking.status}`}>{booking.status}</span>
                    <span className="table-actions">
                      {booking.status === 'confirmed' && <button className="text-button text-danger" disabled={busy} onClick={() => updateBooking(booking._id, 'cancelled')}>Cancel</button>}
                      {booking.status === 'confirmed' && <button className="text-button" disabled={busy} onClick={() => updateBooking(booking._id, 'checked_in')}>Check in</button>}
                      {booking.status === 'checked_in' && <button className="text-button" disabled={busy} onClick={() => updateBooking(booking._id, 'checked_out')}>Check out</button>}
                      {booking.status === 'confirmed' && new Date(booking.endTime) <= new Date() &&
                        <button className="text-button" disabled={busy} onClick={() => updateBooking(booking._id, 'completed')}>Complete</button>}
                      {booking.status === 'checked_out' && <button className="text-button" disabled={busy} onClick={() => updateBooking(booking._id, 'completed')}>Complete</button>}
                    </span>
                  </div>
                ))}
              </div>
            ) : <p className="inline-empty">{bookings.length ? 'No reservations match these filters.' : 'No reservations have been made yet.'}</p>}
          </section>

          <section className="admin-panel admin-payments" id="admin-payments">
            <div className="section-heading">
              <div><p className="section-kicker">Test transactions</p><h2>Payment records</h2></div>
              <span className="microcopy">{payments.length} records</span>
            </div>
            {payments.length ? (
              <div className="admin-booking-table">
                <div className="admin-table-head"><span>Customer</span><span>Transaction</span><span>Facility</span><span>Amount</span><span>Status</span></div>
                {payments.map((payment) => (
                  <div className="admin-table-row" key={payment._id}>
                    <span><strong>{payment.booking?.user?.name || 'Unknown'}</strong><small>{payment.booking?.user?.email}</small></span>
                    <span>{payment.transactionReference}<small>{payment.method?.toUpperCase()} · simulated</small></span>
                    <span>{payment.booking?.parkingSlot?.parkingLot?.name || '—'}<small>Booking {payment.booking?.bookingReference}</small></span>
                    <span>₹{Number(payment.amount).toFixed(2)}<small>{payment.currency}</small></span>
                    <span className={`status-tag status-${payment.status}`}>{payment.status}</span>
                  </div>
                ))}
              </div>
            ) : <p className="inline-empty">Test payment transactions will appear here.</p>}
          </section>

          <section className="admin-panel admin-users" id="admin-users">
            <div className="section-heading">
              <div><p className="section-kicker">Access control</p><h2>User management</h2></div>
              <span className="microcopy">{usersTotal} accounts</span>
            </div>
            <form className="admin-filter-row" onSubmit={searchUsers}>
              <label>Find an account
                <input type="search" value={userQuery} placeholder="Name or email"
                  onChange={(event) => setUserQuery(event.target.value)} />
              </label>
              <button className="button button-outline button-small" disabled={busy}>Search users</button>
            </form>
            {users.length ? (
              <div className="admin-user-table">
                {users.map((target) => (
                  <div className="admin-user-row" key={target._id}>
                    <span><strong>{target.name}</strong><small>{target.email}</small></span>
                    <span className={`role-badge role-${target.role}`}>{target.role}</span>
                    <span className="microcopy">{target._id === currentUser.id ? 'You' : new Date(target.createdAt).toLocaleDateString()}</span>
                    <button type="button" className="text-button"
                      disabled={busy || target._id === currentUser.id}
                      onClick={() => changeUserRole(target)}>
                      {target._id === currentUser.id ? 'Current admin' : target.role === 'admin' ? 'Remove admin' : 'Make admin'}
                    </button>
                  </div>
                ))}
                {usersPage * 100 < usersTotal && (
                  <button type="button" className="button button-outline button-small" disabled={busy}
                    onClick={() => fetchUsers(userQuery, usersPage + 1, true)}>Load more accounts</button>
                )}
              </div>
            ) : <p className="inline-empty">No accounts match this search.</p>}
          </section>
        </div>
      </div>
    </section>
  )
}
