require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');

// Services
const { createCheckoutSession, getCheckoutSession } = require('./services/stripe');
const { sendBookingConfirmation } = require('./services/email');

// Database
const { createUser, findUserByEmail, findUserById, getAllUsers, getUserCount } = require('./database/users');
const { createBooking, getBookingByReference, getBookingsByUserId, getBookingsByEmail,
  getAllBookings, updateBookingStatus, getBookingCount, getRecentBookingCount, getTotalRevenue } = require('./database/bookings');
const { createPayment, getPaymentBySessionId, getAllPayments, getPaymentCount, getTotalPaidAmount } = require('./database/payments');

// Auth middleware
const { generateToken, requireAuth, optionalAuth, requireAdmin } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Middleware ──────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Hotel data
const hotels = require('./data/hotels.json');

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
 * POST /api/auth/signup — Create new account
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

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const password_hash = await bcrypt.hash(password, salt);

    // Determine role (first admin email gets admin role)
    const role = email === process.env.ADMIN_EMAIL ? 'admin' : 'user';

    const user = createUser({ name, email, password_hash, phone: phone || '', role });
    const token = generateToken({ id: user.id, email: user.email, role: user.role });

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
 * POST /api/auth/signin — Login
 */
app.post('/api/auth/signin', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = findUserByEmail(email);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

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
 * POST /api/create-checkout-session — Create Stripe Checkout session
 */
app.post('/api/create-checkout-session', optionalAuth, async (req, res) => {
  try {
    const baseUrl = process.env.BASE_URL || `http://localhost:${PORT}`;
    const bookingData = { ...req.body, baseUrl };

    console.log('Creating checkout session for:', bookingData.hotelName);

    const { session, bookingReference } = await createCheckoutSession(bookingData);

    // Create booking in DB as pending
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

    // Create payment record
    createPayment({
      booking_id: booking.id,
      stripe_session_id: session.id,
      payment_status: 'pending',
      amount: session.amount_total / 100,
      currency: 'nzd',
      receipt_email: bookingData.guestEmail,
    });

    console.log(`Booking ${bookingReference} created (pending payment)`);

    res.json({
      sessionId: session.id,
      url: session.url,
      bookingReference,
    });
  } catch (error) {
    console.error('Checkout session error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/booking-confirm — After successful payment, confirm booking and send email
 */
app.get('/api/booking-confirm', async (req, res) => {
  try {
    const { session_id } = req.query;

    if (!session_id) {
      return res.status(400).json({ error: 'Session ID is required' });
    }

    // Check if we already processed this session
    const existingPayment = getPaymentBySessionId(session_id);
    if (existingPayment && existingPayment.payment_status === 'paid') {
      // Already confirmed — return booking details
      const existingBooking = getBookingByReference(
        (await getCheckoutSession(session_id)).metadata.bookingReference
      );
      if (existingBooking) {
        return res.json({ success: true, booking: existingBooking, alreadyConfirmed: true });
      }
    }

    const session = await getCheckoutSession(session_id);

    if (session.payment_status !== 'paid') {
      return res.status(400).json({ error: 'Payment not completed' });
    }

    const meta = session.metadata;

    // Update booking status to confirmed
    const booking = getBookingByReference(meta.bookingReference);
    if (booking) {
      updateBookingStatus(booking.id, 'confirmed');

      // Update payment record
      if (existingPayment) {
        const db = require('./database/init');
        db.prepare('UPDATE payments SET payment_status = ?, stripe_payment_intent = ? WHERE stripe_session_id = ?')
          .run('paid', session.payment_intent || '', session_id);
      }
    }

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

    // Send confirmation email
    try {
      await sendBookingConfirmation(bookingDetails);
      console.log(`✅ Confirmation email sent to ${bookingDetails.guestEmail}`);
    } catch (emailError) {
      console.error('⚠️ Email sending failed:', emailError.message);
    }

    console.log(`✅ Booking ${meta.bookingReference} confirmed and paid!`);

    res.json({
      success: true,
      booking: bookingDetails,
    });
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
  try {
    res.json({ bookings: getAllBookings() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/admin/payments', requireAuth, requireAdmin, (req, res) => {
  try {
    res.json({ payments: getAllPayments() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/admin/users', requireAuth, requireAdmin, (req, res) => {
  try {
    res.json({ users: getAllUsers() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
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
  ║   Email:    ${process.env.EMAIL_USER ? '✅ Configured' : '❌ Not configured'}                    ║
  ║   Database: ✅ SQLite                             ║
  ║   Auth:     ✅ JWT                                ║
  ║                                                  ║
  ╚══════════════════════════════════════════════════╝
  `);
});
