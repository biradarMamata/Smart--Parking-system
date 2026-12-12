import { useEffect } from 'react'

const formatDate = (value) => new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
}).format(new Date(value))

export function ReceiptDialog({ booking, onClose }) {
  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return (
    <div className="receipt-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="receipt-dialog" role="dialog" aria-modal="true" aria-labelledby="receipt-title">
        <div className="receipt-printable">
          <p className="section-kicker">Parkline · Reservation record</p>
          <h2 id="receipt-title">Booking receipt</h2>
          <p className="receipt-reference">{booking.bookingReference}</p>
          {booking.payment?.transactionReference && (
            <p className="receipt-reference receipt-payment-reference">
              Payment {booking.payment.transactionReference}
            </p>
          )}
          <div className="booking-pass-qr" aria-label={`Booking reference ${booking.bookingReference}`}>
            <span>{booking.bookingReference}</span>
            <small>Reference pass · not a barrier control</small>
          </div>
          <dl className="receipt-details">
            <div><dt>Facility</dt><dd>{booking.parkingSlot?.parkingLot?.name || 'Parking facility'}</dd></div>
            <div><dt>Address</dt><dd>{booking.parkingSlot?.parkingLot?.address || 'Address unavailable'}</dd></div>
            <div><dt>Space</dt><dd>{booking.parkingSlot?.slotNumber || '—'}</dd></div>
            <div><dt>Reservation</dt><dd>{formatDate(booking.startTime)} – {formatDate(booking.endTime)}</dd></div>
            <div><dt>Status</dt><dd>{booking.status}</dd></div>
            {booking.amount !== undefined && <div><dt>Paid amount</dt><dd>{booking.currency || 'INR'} {Number(booking.amount).toFixed(2)}</dd></div>}
            {booking.payment?.status && <div><dt>Payment status</dt><dd>{booking.payment.status}</dd></div>}
            {booking.payment?.method && <div><dt>Test method</dt><dd>{booking.payment.method.toUpperCase()}</dd></div>}
            <div><dt>Created</dt><dd>{formatDate(booking.createdAt)}</dd></div>
            {booking.updatedAt && booking.status !== 'confirmed' && (
              <div><dt>Status updated</dt><dd>{formatDate(booking.updatedAt)}</dd></div>
            )}
          </dl>
          <p className="receipt-note">
            This receipt confirms a parking reservation. Payments shown here are simulated test transactions; no real money is charged.
          </p>
        </div>
        <div className="receipt-actions no-print">
          <button type="button" className="button button-outline" onClick={onClose}>Close</button>
          <button type="button" className="button button-primary" onClick={() => window.print()}>
            Print / Save as PDF
          </button>
        </div>
        <p className="receipt-help no-print">Choose “Save as PDF” in your browser’s print dialog to download a copy.</p>
      </section>
    </div>
  )
}
