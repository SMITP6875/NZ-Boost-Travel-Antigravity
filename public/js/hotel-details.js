/**
 * NZ Boost Travel — Hotel Details Page Logic
 * Handles: Gallery, Tabs, Booking Form, Stripe Checkout
 */

let currentHotel = null;
let selectedRoom = null;
let stripePublishableKey = null;

const EXTRAS = [
  { id: 'breakfast', name: 'Daily Breakfast', price: 25 },
  { id: 'spa', name: 'Spa Package', price: 45 },
  { id: 'transfer', name: 'Airport Transfer', price: 35 },
  { id: 'laundry', name: 'Laundry Service', price: 15 },
];

document.addEventListener('DOMContentLoaded', async () => {
  const hotelId = getUrlParam('id');
  if (!hotelId) {
    window.location.href = '/hotels.html';
    return;
  }

  // Fetch Stripe config
  try {
    const configRes = await fetch('/api/config');
    const config = await configRes.json();
    stripePublishableKey = config.stripePublishableKey;
  } catch (e) {
    console.error('Failed to load Stripe config');
  }

  // Fetch hotel data
  try {
    const res = await fetch(`/api/hotels/${hotelId}`);
    if (!res.ok) throw new Error('Hotel not found');
    currentHotel = await res.json();
    renderHotelDetails(currentHotel);
  } catch (err) {
    document.getElementById('hotel-content').innerHTML = `
      <div style="text-align:center;padding:100px 20px;">
        <h2>Hotel Not Found</h2>
        <p style="color:var(--text-muted);margin:12px 0 24px;">The property you're looking for doesn't exist.</p>
        <a href="/hotels.html" class="btn-primary">Browse Hotels</a>
      </div>`;
  }
});

function renderHotelDetails(hotel) {
  const content = document.getElementById('hotel-content');
  selectedRoom = hotel.rooms ? hotel.rooms[0] : null;

  content.innerHTML = `
    <div class="hotel-details__layout">
      <!-- Left Column -->
      <div>
        <!-- Gallery -->
        <div class="gallery">
          <img id="gallery-main" class="gallery__main" src="${hotel.images[0]}" alt="${escapeHtml(hotel.name)}">
          <div class="gallery__thumbs">
            ${hotel.images.map((img, i) => `
              <img class="gallery__thumb ${i === 0 ? 'active' : ''}" src="${img}" alt="Photo ${i + 1}" onclick="changeGalleryImage(this, '${img}')">
            `).join('')}
          </div>
        </div>

        <!-- Hotel Info -->
        <div class="hotel-info">
          <div class="hotel-info__stars">
            <span class="stars">${starsHtml(hotel.rating)}</span>
            ${hotel.badge ? `<span class="badge">${hotel.badge}</span>` : ''}
          </div>
          <h1>${escapeHtml(hotel.name)}</h1>
          <div class="hotel-info__location">
            <span>
              <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0116 0z"/><circle cx="12" cy="10" r="3"/></svg>
              ${escapeHtml(hotel.location)}, New Zealand
            </span>
            <small>${escapeHtml(hotel.address)}</small>
          </div>

          <!-- Tabs -->
          <div class="tabs">
            <button class="tab-btn active" onclick="switchTab(this, 'overview')">Overview</button>
            <button class="tab-btn" onclick="switchTab(this, 'rooms')">Rooms</button>
            <button class="tab-btn" onclick="switchTab(this, 'amenities')">Amenities</button>
          </div>

          <div id="tab-overview" class="tab-content active">
            <p>${escapeHtml(hotel.overview)}</p>
          </div>

          <div id="tab-rooms" class="tab-content">
            ${hotel.rooms ? hotel.rooms.map(room => `
              <div class="room-card" id="room-${room.name.replace(/\s+/g, '-')}">
                <div class="room-card__info">
                  <h4>${escapeHtml(room.name)}</h4>
                  <div class="room-card__meta">
                    <span>📐 ${room.size}</span>
                    <span>🛏️ ${room.beds}</span>
                  </div>
                  <div class="room-card__features">
                    ${room.features.map(f => `<span>${escapeHtml(f)}</span>`).join('')}
                  </div>
                </div>
                <div class="room-card__price">
                  <strong>$${room.price}</strong>
                  <small>/night</small>
                  <button class="btn-select-room" onclick="selectRoom('${escapeHtml(room.name)}', ${room.price})">Select</button>
                </div>
              </div>
            `).join('') : '<p>Room information not available.</p>'}
          </div>

          <div id="tab-amenities" class="tab-content">
            <div class="amenities-grid">
              ${hotel.amenities.map(a => `
                <div class="amenity-item">
                  ${amenityIcon(a)}
                  <span>${a}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>

      <!-- Right Column — Booking Card -->
      <div>
        <div class="booking-card">
          <div class="booking-card__price">
            <small>Starting from</small>
            <strong>$${hotel.price} <span>/${hotel.priceLabel || 'per'}</span></strong>
            <p class="price-note">Includes taxes & fees</p>
          </div>
          <div class="booking-card__body">
            <button class="btn-book-now" onclick="openBookingModal()">
              Book Now <span>→</span>
            </button>
            <ul class="booking-card__features">
              <li>
                <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><path d="M22 4L12 14.01l-3-3"/></svg>
                Free cancellation up to 24 hours
              </li>
              <li>
                <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><path d="M22 4L12 14.01l-3-3"/></svg>
                Instant Confirmation
              </li>
              <li>
                <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><path d="M22 4L12 14.01l-3-3"/></svg>
                Secure Stripe Payment
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>

    <!-- Booking Modal -->
    <div class="modal-overlay" id="booking-modal">
      <div class="modal">
        <div class="modal__header">
          <h2>Complete Your Booking</h2>
          <button class="modal__close" onclick="closeBookingModal()">✕</button>
        </div>
        <div class="modal__body">
          <!-- Dates & Room -->
          <div class="form-section">
            <h3>
              <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
              Stay Details
            </h3>
            <div class="form-grid">
              <div class="form-group">
                <label for="check-in">Check-in Date</label>
                <input type="date" id="check-in" required>
              </div>
              <div class="form-group">
                <label for="check-out">Check-out Date</label>
                <input type="date" id="check-out" required>
              </div>
              <div class="form-group">
                <label for="room-select">Room Type</label>
                <select id="room-select" onchange="onRoomChange(this)">
                  ${hotel.rooms ? hotel.rooms.map((r, i) => `
                    <option value="${i}" ${i === 0 ? 'selected' : ''}>${escapeHtml(r.name)} — $${r.price}/night</option>
                  `).join('') : '<option>Standard Room</option>'}
                </select>
              </div>
              <div class="form-group">
                <label for="guests-select">Guests</label>
                <select id="guests-select">
                  <option>1 Adult</option>
                  <option selected>2 Adults</option>
                  <option>2 Adults, 1 Child</option>
                  <option>2 Adults, 2 Children</option>
                </select>
              </div>
            </div>
          </div>

          <!-- Guest Info -->
          <div class="form-section">
            <h3>
              <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              Guest Information
            </h3>
            <div class="form-grid">
              <div class="form-group">
                <label for="guest-name">Full Name *</label>
                <input type="text" id="guest-name" placeholder="John Smith" required>
              </div>
              <div class="form-group">
                <label for="guest-email">Email Address *</label>
                <input type="email" id="guest-email" placeholder="john@example.com" required>
              </div>
              <div class="form-group">
                <label for="guest-phone">Phone Number</label>
                <input type="tel" id="guest-phone" placeholder="+64 21 234 567">
              </div>
              <div class="form-group">
                <label for="guest-country">Country</label>
                <select id="guest-country">
                  <option selected>New Zealand</option>
                  <option>Australia</option>
                  <option>United Kingdom</option>
                  <option>United States</option>
                  <option>Other</option>
                </select>
              </div>
            </div>
          </div>

          <!-- Extras -->
          <div class="form-section">
            <h3>
              <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
              Extras
            </h3>
            <div class="extras-grid">
              ${EXTRAS.map(e => `
                <label class="extra-item" for="extra-${e.id}">
                  <input type="checkbox" id="extra-${e.id}" data-price="${e.price}" data-name="${e.name}" onchange="updatePriceSummary()">
                  <span class="extra-item__check"></span>
                  <span class="extra-item__name">${e.name}</span>
                  <span class="extra-price">+$${e.price}</span>
                </label>
              `).join('')}
            </div>
          </div>

          <!-- Special Requests -->
          <div class="form-section">
            <div class="form-group full">
              <label for="special-requests">Special Requests</label>
              <textarea id="special-requests" placeholder="Any special requirements or requests..."></textarea>
            </div>
          </div>

          <!-- Price Summary -->
          <div class="price-summary" id="price-summary">
            <div class="price-summary__row">
              <span>Room: <span id="summary-room-name">${selectedRoom ? escapeHtml(selectedRoom.name) : 'Standard'}</span></span>
              <span>$<span id="summary-room-price">${selectedRoom ? selectedRoom.price : hotel.price}</span></span>
            </div>
            <div class="price-summary__row" id="summary-extras-row" style="display:none;">
              <span>Extras</span>
              <span>$<span id="summary-extras">0</span></span>
            </div>
            <div class="price-summary__row">
              <span>GST (15%)</span>
              <span>$<span id="summary-gst">0</span></span>
            </div>
            <div class="price-summary__row total">
              <span>Total</span>
              <span>NZD $<span id="summary-total">0</span></span>
            </div>
          </div>

          <!-- Pay Button -->
          <button class="btn-pay" id="btn-pay" onclick="handlePayment()">
            <span class="btn-pay__text">
              <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect width="20" height="14" x="2" y="5" rx="2"/><path d="M2 10h20"/></svg>
              Pay Now — NZD $<span id="btn-pay-total">0</span>
            </span>
            <div class="spinner"></div>
          </button>

          <div class="stripe-badge">
            <svg viewBox="0 0 60 25" fill="#6772e5" xmlns="http://www.w3.org/2000/svg"><path d="M59.64 14.28h-8.06c.19 1.93 1.6 2.55 3.2 2.55 1.64 0 2.96-.37 4.05-.95v3.32a12.3 12.3 0 01-4.56.85c-4.14 0-6.94-2.47-6.94-6.93 0-3.85 2.29-6.96 6.18-6.96 3.76 0 6.13 3 6.13 6.7v1.42zm-7.98-2.54h4.1c0-1.55-.73-2.78-2.03-2.78-1.22 0-1.88 1.11-2.07 2.78zM40.96 20.3c-1.44 0-2.32-.53-2.32-.53l.02-13.03-4.23.72v16.14s1.86 1.5 5.31 1.5c4.56 0 6.42-3.08 6.42-6.93 0-4.22-2.63-6.64-5.58-6.64-1.87 0-3.06.94-3.06.94l.24-1.34h-3.95l-1.02 18.51h4.33l.28-5.04s.93.63 2.4.63c2.17 0 4.38-1.72 4.38-6.84 0-3.23-1.52-5.34-3.22-5.34z"/></svg>
            Secured by Stripe
          </div>
        </div>
      </div>
    </div>
  `;

  // Pre-fill user data if logged in
  const user = getUser();
  if (user) {
    const nameInput = document.getElementById('guest-name');
    const emailInput = document.getElementById('guest-email');
    if (nameInput && user.name) nameInput.value = user.name;
    if (emailInput && user.email) emailInput.value = user.email;
  }

  // Set default dates
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dayAfter = new Date(today);
  dayAfter.setDate(dayAfter.getDate() + 2);

  const checkInInput = document.getElementById('check-in');
  const checkOutInput = document.getElementById('check-out');
  if (checkInInput) checkInInput.value = tomorrow.toISOString().split('T')[0];
  if (checkOutInput) checkOutInput.value = dayAfter.toISOString().split('T')[0];

  updatePriceSummary();
}

// ─── Gallery ────────────────────────────────────────────

function changeGalleryImage(thumb, src) {
  document.getElementById('gallery-main').src = src;
  document.querySelectorAll('.gallery__thumb').forEach(t => t.classList.remove('active'));
  thumb.classList.add('active');
}

// ─── Tabs ───────────────────────────────────────────────

function switchTab(btn, tabId) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById(`tab-${tabId}`).classList.add('active');
}

// ─── Room Selection ─────────────────────────────────────

function selectRoom(name, price) {
  selectedRoom = { name, price };
  const select = document.getElementById('room-select');
  if (select) {
    for (let i = 0; i < select.options.length; i++) {
      if (select.options[i].text.includes(name)) {
        select.selectedIndex = i;
        break;
      }
    }
  }
  updatePriceSummary();
  openBookingModal();
}

function onRoomChange(select) {
  const idx = select.value;
  if (currentHotel && currentHotel.rooms && currentHotel.rooms[idx]) {
    selectedRoom = currentHotel.rooms[idx];
  }
  updatePriceSummary();
}

// ─── Booking Modal ──────────────────────────────────────

function openBookingModal() {
  document.getElementById('booking-modal').classList.add('open');
  document.body.style.overflow = 'hidden';
  updatePriceSummary();
}

function closeBookingModal() {
  document.getElementById('booking-modal').classList.remove('open');
  document.body.style.overflow = '';
}

// ─── Price Calculation ──────────────────────────────────

function updatePriceSummary() {
  const roomPrice = selectedRoom ? selectedRoom.price : (currentHotel ? currentHotel.price : 0);
  const roomName = selectedRoom ? selectedRoom.name : 'Standard Room';

  // Calculate extras
  let extrasTotal = 0;
  document.querySelectorAll('.extras-grid input[type="checkbox"]:checked').forEach(cb => {
    extrasTotal += parseFloat(cb.dataset.price);
  });

  const subtotal = roomPrice + extrasTotal;
  const gst = Math.round(subtotal * 0.15 * 100) / 100;
  const total = (subtotal + gst).toFixed(2);

  // Update display
  const el = (id) => document.getElementById(id);
  if (el('summary-room-name')) el('summary-room-name').textContent = roomName;
  if (el('summary-room-price')) el('summary-room-price').textContent = roomPrice.toFixed(2);

  const extrasRow = el('summary-extras-row');
  if (extrasRow) extrasRow.style.display = extrasTotal > 0 ? 'flex' : 'none';
  if (el('summary-extras')) el('summary-extras').textContent = extrasTotal.toFixed(2);
  if (el('summary-gst')) el('summary-gst').textContent = gst.toFixed(2);
  if (el('summary-total')) el('summary-total').textContent = total;
  if (el('btn-pay-total')) el('btn-pay-total').textContent = total;
}

// ─── Stripe Payment Handler ─────────────────────────────

async function handlePayment() {
  const btn = document.getElementById('btn-pay');

  // Validate required fields
  const guestName = document.getElementById('guest-name').value.trim();
  const guestEmail = document.getElementById('guest-email').value.trim();
  const checkIn = document.getElementById('check-in').value;
  const checkOut = document.getElementById('check-out').value;

  if (!guestName || !guestEmail) {
    showToast('Please fill in your name and email address.', 'error');
    return;
  }

  if (!checkIn || !checkOut) {
    showToast('Please select check-in and check-out dates.', 'error');
    return;
  }

  if (new Date(checkOut) <= new Date(checkIn)) {
    showToast('Check-out date must be after check-in date.', 'error');
    return;
  }

  // Gather extras
  const extras = [];
  document.querySelectorAll('.extras-grid input[type="checkbox"]:checked').forEach(cb => {
    extras.push({ name: cb.dataset.name, price: parseFloat(cb.dataset.price) });
  });

  const roomPrice = selectedRoom ? selectedRoom.price : currentHotel.price;
  const roomName = selectedRoom ? selectedRoom.name : 'Standard Room';

  // Loading state
  btn.classList.add('loading');
  btn.disabled = true;

  try {
    const response = await fetch('/api/create-checkout-session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
      body: JSON.stringify({
        hotelId: currentHotel.id,
        hotelName: currentHotel.name,
        roomName,
        roomPrice,
        extras,
        guestName,
        guestEmail,
        guestPhone: document.getElementById('guest-phone').value.trim(),
        guestCountry: document.getElementById('guest-country').value,
        checkIn,
        checkOut,
        guests: document.getElementById('guests-select').value,
        specialRequests: document.getElementById('special-requests').value.trim(),
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Failed to create checkout session');
    }

    // Redirect to Stripe Checkout
    if (data.url) {
      showToast('Redirecting to secure payment...', 'info');
      window.location.href = data.url;
    } else {
      throw new Error('No checkout URL received');
    }
  } catch (error) {
    console.error('Payment error:', error);
    showToast(error.message || 'Payment failed. Please try again.', 'error');
    btn.classList.remove('loading');
    btn.disabled = false;
  }
}
