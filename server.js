require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');

// Services
const { stripe, createCheckoutSession, getCheckoutSession } = require('./services/stripe');
const { sendBookingConfirmation, sendPaymentSuccessEmail, sendWelcomeEmail, getAllEmailLogs } = require('./services/email');

// Database
const { createUser, findUserByEmail, findUserById, getAllUsers, getUserCount, markWelcomeEmailSent, isWelcomeEmailSent } = require('./database/users');
const { createBooking, getBookingByReference, getBookingsByUserId, getBookingsByEmail,
  getAllBookings, updateBookingStatus, getBookingCount, getRecentBookingCount, getTotalRevenue } = require('./database/bookings');
const { createPayment, getPaymentBySessionId, getAllPayments, getPaymentCount, getTotalPaidAmount,
  updatePaymentStatus, updatePaymentStatusBySessionId, getAllPaymentStatusHistory } = require('./database/payments');
const { createSigninLog, getAllSigninLogs, getRecentSigninLogs } = require('./database/signin-logs');

// Auth middleware
const { generateToken, requireAuth, optionalAuth, requireAdmin } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Stripe Webhook (MUST be before express.json()) ─────
app.post('/api/webhooks/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event;
  try {
    if (webhookSecret && sig) {
      event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    } else {
      // Fallback: parse without verification (dev mode)
      event = JSON.parse(req.body.toString());
      console.warn('⚠️ Webhook signature not verified (no STRIPE_WEBHOOK_SECRET set)');
    }
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        if (session.payment_status === 'paid') {
          await handleSuccessfulPayment(session);
        }
        break;
      }
      case 'checkout.session.expired': {
        const session = event.data.object;
        const meta = session.metadata || {};
        if (meta.bookingReference) {
          const booking = getBookingByReference(meta.bookingReference);
          if (booking && booking.status === 'pending') {
            updateBookingStatus(booking.id, 'cancelled');
          }
          updatePaymentStatusBySessionId(session.id, 'expired', '', 'Checkout session expired');
        }
        break;
      }
      case 'payment_intent.payment_failed': {
        const intent = event.data.object;
        console.log(`Payment failed for intent ${intent.id}`);
        break;
      }
    }
  } catch (err) {
    console.error('Webhook handler error:', err.message);
  }

  res.json({ received: true });
});

// ─── Middleware ──────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Hotel data
const hotels = require('./data/hotels.json');

// ─── Helper: Handle successful payment (used by webhook + confirm endpoint)
async function handleSuccessfulPayment(session) {
  const meta = session.metadata || {};
  const reference = meta.bookingReference;
  if (!reference) return;

  // Update booking
  const booking = getBookingByReference(reference);
  if (booking && booking.status !== 'confirmed') {
    updateBookingStatus(booking.id, 'confirmed');
  }

  // Update payment
  updatePaymentStatusBySessionId(session.id, 'paid', session.payment_intent || '', 'Payment confirmed');

  // Build booking details for emails
  const bookingDetails = {
    reference,
    hotelName: meta.hotelName,
    roomName: meta.roomName,
    roomPrice: parseFloat(meta.roomPrice || 0),
    extrasTotal: parseFloat(meta.extrasTotal || 0),
    gst: parseFloat(meta.gst || 0),
    totalAmount: session.amount_total,
    guestName: meta.guestName,
    guestEmail: meta.guestEmail,
    guestPhone: meta.guestPhone,
    checkIn: meta.checkIn,
    checkOut: meta.checkOut,
    guests: meta.guests,
    specialRequests: meta.specialRequests,
    extras: JSON.parse(meta.extras || '[]'),
  };

  // Send payment success email (non-blocking, deduped)
  try {
    await sendPaymentSuccessEmail({
      guestEmail: meta.guestEmail,
      guestName: meta.guestName,
      reference,
      totalAmount: session.amount_total,
      hotelName: meta.hotelName,
    });
  } catch (e) { console.error('Payment email error:', e.message); }

  // Send booking confirmation email (non-blocking, deduped)
  try {
    await sendBookingConfirmation(bookingDetails);
  } catch (e) { console.error('Booking email error:', e.message); }

  console.log(`✅ Booking ${reference} confirmed and paid!`);
}

// ═══════════════════════════════════════════════════════════
// Hotel API Routes
// ═══════════════════════════════════════════════════════════

app.get('/api/hotels', (req, res) => {
  res.json(hotels);
});

app.get('/api/hotels/:id', (req, res) => {
  const hotel = hotels.find(h => h.id === req.params.id);
  if (!hotel) return res.status(404).json({ error: 'Hotel not found' });
  res.json(hotel);
});

app.get('/api/config', (req, res) => {
  res.json({ stripePublishableKey: process.env.STRIPE_PUBLISHABLE_KEY });
});

// ═══════════════════════════════════════════════════════════
// Authentication Routes
// ═══════════════════════════════════════════════════════════

/**
 * POST /api/auth/signup — Create new account + send welcome email
 */
app.post('/api/auth/signup', async (req, res) => {
  try {
    const { name, email, password, phone } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const salt = await bcrypt.genSalt(10);
    const password_hash = await bcrypt.hash(password, salt);
    const role = email === process.env.ADMIN_EMAIL ? 'admin' : 'user';

    const user = createUser({ name, email, password_hash, phone: phone || '', role });
    const token = generateToken({ id: user.id, email: user.email, role: user.role });

    // Log successful signup as a signin event
    createSigninLog({
      user_id: user.id,
      email: user.email,
      status: 'signup',
      ip_address: req.ip || req.connection?.remoteAddress || '',
      user_agent: req.headers['user-agent'] || '',
    });

    // Send welcome email asynchronously (non-blocking)
    if (!isWelcomeEmailSent(user.id)) {
      sendWelcomeEmail({ name, email }).then(() => {
        markWelcomeEmailSent(user.id);
      }).catch(err => {
        console.error('Welcome email async error:', err.message);
      });
    }

    res.status(201).json({
      success: true,
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
  } catch (error) {
    console.error('Signup error:', error.message);
    res.status(400).json({ error: error.message });
  }
});

/**
 * POST /api/auth/signin — Login + log activity
 */
app.post('/api/auth/signin', async (req, res) => {
  try {
    const { email, password } = req.body;
    const ip = req.ip || req.connection?.remoteAddress || '';
    const ua = req.headers['user-agent'] || '';

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = findUserByEmail(email);
    if (!user) {
      createSigninLog({ email, status: 'failed', ip_address: ip, user_agent: ua, failure_reason: 'User not found' });
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      createSigninLog({ user_id: user.id, email, status: 'failed', ip_address: ip, user_agent: ua, failure_reason: 'Wrong password' });
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // Log successful signin
    createSigninLog({ user_id: user.id, email, status: 'success', ip_address: ip, user_agent: ua });

    const token = generateToken({ id: user.id, email: user.email, role: user.role });

    res.json({
      success: true,
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
  } catch (error) {
    console.error('Signin error:', error.message);
    res.status(500).json({ error: 'Server error. Please try again.' });
  }
});

/**
 * GET /api/auth/me — Get current user profile
 */
app.get('/api/auth/me', requireAuth, (req, res) => {
  const user = findUserById(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
});

// ═══════════════════════════════════════════════════════════
// Booking & Payment Routes
// ═══════════════════════════════════════════════════════════

/**
 * POST /api/create-checkout-session
 */
app.post('/api/create-checkout-session', optionalAuth, async (req, res) => {
  try {
    const baseUrl = process.env.BASE_URL || `http://localhost:${PORT}`;
    const bookingData = { ...req.body, baseUrl };

    console.log('Creating checkout session for:', bookingData.hotelName);

    const { session, bookingReference } = await createCheckoutSession(bookingData);

    const booking = createBooking({
      reference: bookingReference,
      user_id: req.user ? req.user.id : null,
      hotel_id: bookingData.hotelId || '',
      hotel_name: bookingData.hotelName,
      room_name: bookingData.roomName || 'Standard Room',
      room_price: bookingData.roomPrice || 0,
      check_in: bookingData.checkIn || '',
      check_out: bookingData.checkOut || '',
      guests: bookingData.guests || '2 Adults',
      extras_json: JSON.stringify(bookingData.extras || []),
      extras_total: bookingData.extras ? bookingData.extras.reduce((s, e) => s + (e.price || 0), 0) : 0,
      gst: bookingData.gst || 0,
      total_amount: session.amount_total / 100,
      special_requests: bookingData.specialRequests || '',
      guest_name: bookingData.guestName,
      guest_email: bookingData.guestEmail,
      guest_phone: bookingData.guestPhone || '',
      status: 'pending',
    });

    createPayment({
      booking_id: booking.id,
      stripe_session_id: session.id,
      payment_status: 'pending',
      amount: session.amount_total / 100,
      currency: 'nzd',
      receipt_email: bookingData.guestEmail,
    });

    console.log(`Booking ${bookingReference} created (pending payment)`);

    res.json({ sessionId: session.id, url: session.url, bookingReference });
  } catch (error) {
    console.error('Checkout session error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/booking-confirm — Fallback confirmation after redirect from Stripe
 */
app.get('/api/booking-confirm', async (req, res) => {
  try {
    const { session_id } = req.query;
    if (!session_id) {
      return res.status(400).json({ error: 'Session ID is required' });
    }

    // Check if already processed
    const existingPayment = getPaymentBySessionId(session_id);
    if (existingPayment && existingPayment.payment_status === 'paid') {
      const session = await getCheckoutSession(session_id);
      const existingBooking = getBookingByReference(session.metadata.bookingReference);
      if (existingBooking) {
        return res.json({ success: true, booking: existingBooking, alreadyConfirmed: true });
      }
    }

    const session = await getCheckoutSession(session_id);

    if (session.payment_status !== 'paid') {
      return res.status(400).json({ error: 'Payment not completed' });
    }

    // Process the successful payment (idempotent — emails are deduped)
    await handleSuccessfulPayment(session);

    const meta = session.metadata;
    const bookingDetails = {
      reference: meta.bookingReference,
      hotelName: meta.hotelName,
      roomName: meta.roomName,
      roomPrice: parseFloat(meta.roomPrice),
      extrasTotal: parseFloat(meta.extrasTotal),
      gst: parseFloat(meta.gst),
      totalAmount: session.amount_total,
      guestName: meta.guestName,
      guestEmail: meta.guestEmail,
      guestPhone: meta.guestPhone,
      checkIn: meta.checkIn,
      checkOut: meta.checkOut,
      guests: meta.guests,
      specialRequests: meta.specialRequests,
      extras: JSON.parse(meta.extras || '[]'),
    };

    res.json({ success: true, booking: bookingDetails });
  } catch (error) {
    console.error('Booking confirmation error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/my-bookings — User's booking history
 */
app.get('/api/my-bookings', requireAuth, (req, res) => {
  try {
    const bookings = getBookingsByUserId(req.user.id);
    res.json({ bookings });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ═══════════════════════════════════════════════════════════
// Admin Routes
// ═══════════════════════════════════════════════════════════

app.get('/api/admin/stats', requireAuth, requireAdmin, (req, res) => {
  try {
    res.json({
      users: getUserCount(),
      bookings: getBookingCount(),
      recentBookings: getRecentBookingCount(),
      payments: getPaymentCount(),
      totalRevenue: getTotalRevenue(),
      totalPaid: getTotalPaidAmount(),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/admin/bookings', requireAuth, requireAdmin, (req, res) => {
  try { res.json({ bookings: getAllBookings() }); }
  catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/api/admin/payments', requireAuth, requireAdmin, (req, res) => {
  try { res.json({ payments: getAllPayments() }); }
  catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/api/admin/users', requireAuth, requireAdmin, (req, res) => {
  try { res.json({ users: getAllUsers() }); }
  catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/api/admin/signin-logs', requireAuth, requireAdmin, (req, res) => {
  try { res.json({ logs: getAllSigninLogs() }); }
  catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/api/admin/email-logs', requireAuth, requireAdmin, (req, res) => {
  try { res.json({ logs: getAllEmailLogs() }); }
  catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/api/admin/payment-history', requireAuth, requireAdmin, (req, res) => {
  try { res.json({ history: getAllPaymentStatusHistory() }); }
  catch (error) { res.status(500).json({ error: error.message }); }
});

// ─── Catch-all: serve index.html ────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─── Start Server ────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`
  ╔══════════════════════════════════════════════════╗
  ║                                                  ║
  ║   🌿 NZ Boost Travel Server Running              ║
  ║                                                  ║
  ║   Local:    http://localhost:${PORT}                ║
  ║                                                  ║
  ║   Stripe:   ${process.env.STRIPE_SECRET_KEY ? '✅ Configured' : '❌ Not configured'}                    ║
  ║   Webhook:  ${process.env.STRIPE_WEBHOOK_SECRET ? '✅ Configured' : '⚠️  Not configured (dev mode)'}       ║
  ║   Email:    ${process.env.EMAIL_USER ? '✅ Configured' : '❌ Not configured'}                    ║
  ║   Database: ✅ SQLite                             ║
  ║   Auth:     ✅ JWT                                ║
  ║                                                  ║
  ╚══════════════════════════════════════════════════╝
  `);
});
