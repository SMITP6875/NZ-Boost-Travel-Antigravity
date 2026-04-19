const Stripe = require('stripe');

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

/**
 * Create a Stripe Checkout Session for hotel booking
 * @param {Object} bookingData - The booking details
 * @returns {Object} Stripe Checkout Session
 */
async function createCheckoutSession(bookingData) {
  const {
    hotelName,
    hotelId,
    roomName,
    roomPrice,
    extras,
    guestName,
    guestEmail,
    guestPhone,
    guestAddress,
    guestCity,
    guestCountry,
    checkIn,
    checkOut,
    guests,
    specialRequests,
    baseUrl,
  } = bookingData;

  // Calculate pricing
  const extrasTotal = extras
    ? extras.reduce((sum, e) => sum + (e.price || 0), 0)
    : 0;
  const subtotal = roomPrice + extrasTotal;
  const gst = Math.round(subtotal * 0.15 * 100) / 100;
  const total = subtotal + gst;
  const totalCents = Math.round(total * 100);

  // Build line item description
  const lineItemParts = [`Room: ${roomName || 'Standard Room'}`];
  if (checkIn) lineItemParts.push(`Check-in: ${checkIn}`);
  if (checkOut) lineItemParts.push(`Check-out: ${checkOut}`);
  if (extras && extras.length > 0) {
    lineItemParts.push(`Extras: ${extras.map(e => e.name).join(', ')}`);
  }
  lineItemParts.push(`GST (15%) included`);

  const bookingReference = 'NZB-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).substring(2, 6).toUpperCase();

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ['card'],
    mode: 'payment',
    customer_email: guestEmail,
    line_items: [
      {
        price_data: {
          currency: 'nzd',
          product_data: {
            name: `${hotelName} — Accommodation Booking`,
            description: lineItemParts.join(' | '),
          },
          unit_amount: totalCents,
        },
        quantity: 1,
      },
    ],
    metadata: {
      bookingReference,
      hotelId,
      hotelName,
      roomName: roomName || 'Standard Room',
      roomPrice: roomPrice.toString(),
      extrasTotal: extrasTotal.toString(),
      gst: gst.toString(),
      guestName,
      guestEmail,
      guestPhone: guestPhone || '',
      guestAddress: guestAddress || '',
      guestCity: guestCity || '',
      guestCountry: guestCountry || '',
      checkIn: checkIn || '',
      checkOut: checkOut || '',
      guests: guests || '2 Adults',
      specialRequests: specialRequests || '',
      extras: JSON.stringify(extras || []),
    },
    success_url: `${baseUrl}/booking-success.html?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/booking-cancel.html`,
  });

  return { session, bookingReference };
}

/**
 * Retrieve checkout session details
 * @param {string} sessionId - Stripe checkout session ID
 * @returns {Object} Session details
 */
async function getCheckoutSession(sessionId) {
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  return session;
}

module.exports = { createCheckoutSession, getCheckoutSession };
