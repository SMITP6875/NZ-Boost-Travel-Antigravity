/**
 * NZ Boost Travel — Booking Success Page Logic
 * Confirms payment, triggers email, displays booking details
 */

document.addEventListener('DOMContentLoaded', async () => {
  const sessionId = getUrlParam('session_id');
  const container = document.getElementById('success-content');

  if (!sessionId) {
    container.innerHTML = `
      <div class="status-card">
        <div class="status-card__icon">
          <div class="circle cancel">✕</div>
        </div>
        <div class="status-card__body">
          <h1>Invalid Session</h1>
          <p>No booking session found. Please try booking again.</p>
          <div class="status-card__actions">
            <a href="/hotels.html" class="btn-primary">Browse Hotels</a>
          </div>
        </div>
      </div>`;
    return;
  }

  // Show loading state
  container.innerHTML = `
    <div class="status-card">
      <div class="loading-state">
        <div class="spinner-lg"></div>
        <p>Confirming your booking...</p>
      </div>
    </div>`;

  try {
    const res = await fetch(`/api/booking-confirm?session_id=${sessionId}`);
    const data = await res.json();

    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to confirm booking');
    }

    const b = data.booking;
    const totalDisplay = typeof b.totalAmount === 'number'
      ? (b.totalAmount > 100 ? (b.totalAmount / 100).toFixed(2) : b.totalAmount.toFixed(2))
      : '0.00';

    container.innerHTML = `
      <div class="status-card">
        <div class="status-card__icon">
          <div class="circle success">✓</div>
        </div>
        <div class="status-card__body">
          <h1>Booking Confirmed!</h1>
          <p>Your accommodation has been successfully booked and paid for.</p>
          <p style="color:var(--primary);font-weight:500;">A confirmation email has been sent to <strong>${escapeHtml(b.guestEmail || b.guest_email)}</strong></p>

          <div class="booking-ref">${b.reference}</div>

          <div class="booking-details-summary">
            <h3>Booking Details</h3>
            <div class="detail-row">
              <span>Hotel</span>
              <span>${escapeHtml(b.hotelName || b.hotel_name)}</span>
            </div>
            <div class="detail-row">
              <span>Room</span>
              <span>${escapeHtml(b.roomName || b.room_name || 'Standard Room')}</span>
            </div>
            <div class="detail-row">
              <span>Check-in</span>
              <span>${formatDate(b.checkIn || b.check_in)}</span>
            </div>
            <div class="detail-row">
              <span>Check-out</span>
              <span>${formatDate(b.checkOut || b.check_out)}</span>
            </div>
            <div class="detail-row">
              <span>Guests</span>
              <span>${b.guests || '2 Adults'}</span>
            </div>
            <div class="detail-row">
              <span>Guest</span>
              <span>${escapeHtml(b.guestName || b.guest_name)}</span>
            </div>
            <div class="detail-row" style="border-bottom:none;padding-top:12px;border-top:2px solid var(--primary);">
              <span style="color:var(--primary);font-weight:700;font-size:16px;">Total Paid</span>
              <span style="color:var(--primary);font-weight:700;font-size:16px;">NZD $${totalDisplay}</span>
            </div>
          </div>

          <div class="status-card__actions">
            <a href="/" class="btn-primary">Back to Home</a>
            ${isLoggedIn() ? '<a href="/my-bookings.html" class="btn-outline">My Bookings</a>' : ''}
          </div>
        </div>
      </div>`;

  } catch (error) {
    console.error('Confirmation error:', error);
    container.innerHTML = `
      <div class="status-card">
        <div class="status-card__icon">
          <div class="circle cancel">!</div>
        </div>
        <div class="status-card__body">
          <h1>Confirmation Issue</h1>
          <p>Your payment was processed, but we had trouble confirming the details. Please contact support with your booking reference.</p>
          <p style="color:var(--text-muted);font-size:13px;">${escapeHtml(error.message)}</p>
          <div class="status-card__actions">
            <a href="/" class="btn-primary">Back to Home</a>
          </div>
        </div>
      </div>`;
  }
});
