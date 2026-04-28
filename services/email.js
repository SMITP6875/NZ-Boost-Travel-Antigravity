const nodemailer = require('nodemailer');
const db = require('../database/init');

// ─── Email Log Statements ───────────────────────────────
const emailLogStmts = {
  create: db.prepare(`
    INSERT INTO email_logs (type, recipient, booking_reference, subject, status, error_message)
    VALUES (@type, @recipient, @booking_reference, @subject, @status, @error_message)
  `),
  check: db.prepare(`
    SELECT id FROM email_logs WHERE type = ? AND recipient = ? AND booking_reference = ? AND status = 'sent' LIMIT 1
  `),
  getAll: db.prepare('SELECT * FROM email_logs ORDER BY sent_at DESC LIMIT 300'),
};

function isEmailAlreadySent(type, recipient, bookingReference = '') {
  return !!emailLogStmts.check.get(type, recipient, bookingReference || '');
}

function logEmail({ type, recipient, booking_reference = '', subject = '', status = 'sent', error_message = '' }) {
  try {
    emailLogStmts.create.run({ type, recipient, booking_reference: booking_reference || '', subject, status, error_message });
  } catch (err) {
    console.error('Failed to log email:', err.message);
  }
}

function getAllEmailLogs() {
  return emailLogStmts.getAll.all();
}

// ─── Transporter ────────────────────────────────────────
function createTransporter() {
  return nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.EMAIL_PORT) || 587,
    secure: false,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });
}

const fromAddress = () => process.env.EMAIL_FROM || '"NZ Boost Travel" <noreply@nzboosttravel.co.nz>';

// ─── Welcome Email ──────────────────────────────────────
async function sendWelcomeEmail({ name, email }) {
  if (isEmailAlreadySent('welcome', email)) {
    console.log(`Welcome email already sent to ${email}, skipping.`);
    return null;
  }

  const subject = `Welcome to NZ Boost Travel, ${name}!`;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#f0fdf4;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;">
<div style="max-width:600px;margin:0 auto;background:#fff;">
  <div style="background:linear-gradient(135deg,#059669,#022c22);padding:32px 40px;text-align:center;">
    <h1 style="margin:0;color:#fff;font-size:24px;font-weight:300;letter-spacing:1px;">NZ <span style="font-weight:700;">Boost</span> Travel</h1>
    <p style="margin:8px 0 0;color:#a7f3d0;font-size:13px;">Premium New Zealand Accommodation</p>
  </div>
  <div style="padding:40px;text-align:center;">
    <div style="width:64px;height:64px;background:#ecfdf5;border-radius:50%;margin:0 auto 16px;display:flex;align-items:center;justify-content:center;">
      <span style="font-size:32px;">🌿</span>
    </div>
    <h2 style="margin:0 0 8px;color:#111827;font-size:24px;">Welcome, ${name}!</h2>
    <p style="margin:0 0 24px;color:#6b7280;font-size:15px;line-height:1.6;">Your account has been created successfully. Start exploring premium accommodations across New Zealand and the Pacific Islands.</p>
    <a href="${process.env.BASE_URL || 'http://localhost:3000'}/hotels.html" style="display:inline-block;padding:14px 32px;background:linear-gradient(135deg,#059669,#064e3b);color:#fff;border-radius:10px;font-size:15px;font-weight:700;text-decoration:none;">Browse Hotels</a>
  </div>
  <div style="padding:24px 40px;background:#f9fafb;border-top:1px solid #e5e7eb;">
    <div style="display:flex;justify-content:center;gap:32px;text-align:center;">
      <div><div style="font-size:24px;">🏨</div><p style="margin:4px 0 0;color:#6b7280;font-size:12px;">500+ Properties</p></div>
      <div><div style="font-size:24px;">⭐</div><p style="margin:4px 0 0;color:#6b7280;font-size:12px;">Top Rated</p></div>
      <div><div style="font-size:24px;">🔒</div><p style="margin:4px 0 0;color:#6b7280;font-size:12px;">Secure Payment</p></div>
    </div>
  </div>
  <div style="padding:24px 40px;background:#022c22;text-align:center;">
    <p style="margin:0;color:#a7f3d0;font-size:12px;">© ${new Date().getFullYear()} NZ Boost Travel. All rights reserved.</p>
  </div>
</div></body></html>`;

  try {
    const transporter = createTransporter();
    const info = await transporter.sendMail({ from: fromAddress(), to: email, subject, html });
    logEmail({ type: 'welcome', recipient: email, subject, status: 'sent' });
    console.log(`✅ Welcome email sent to ${email}:`, info.messageId);
    return info;
  } catch (err) {
    logEmail({ type: 'welcome', recipient: email, subject, status: 'failed', error_message: err.message });
    console.error(`⚠️ Welcome email failed for ${email}:`, err.message);
    throw err;
  }
}

// ─── Payment Success Email ──────────────────────────────
async function sendPaymentSuccessEmail({ guestEmail, guestName, reference, totalAmount, hotelName }) {
  if (isEmailAlreadySent('payment_success', guestEmail, reference)) {
    console.log(`Payment email already sent for ${reference}, skipping.`);
    return null;
  }

  const displayAmount = typeof totalAmount === 'number'
    ? (totalAmount > 100 ? (totalAmount / 100).toFixed(2) : totalAmount.toFixed(2))
    : '0.00';

  const subject = `Payment Successful — NZD $${displayAmount} | Ref: ${reference}`;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#f0fdf4;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;">
<div style="max-width:600px;margin:0 auto;background:#fff;">
  <div style="background:linear-gradient(135deg,#059669,#022c22);padding:32px 40px;text-align:center;">
    <h1 style="margin:0;color:#fff;font-size:24px;font-weight:300;letter-spacing:1px;">NZ <span style="font-weight:700;">Boost</span> Travel</h1>
  </div>
  <div style="background:#ecfdf5;padding:32px 40px;text-align:center;border-bottom:1px solid #d1fae5;">
    <div style="width:56px;height:56px;background:#059669;border-radius:50%;margin:0 auto 12px;display:flex;align-items:center;justify-content:center;"><span style="color:#fff;font-size:28px;">✓</span></div>
    <h2 style="margin:0;color:#059669;font-size:22px;">Payment Successful!</h2>
    <p style="margin:8px 0 0;color:#6b7280;font-size:14px;">Your payment of <strong>NZD $${displayAmount}</strong> has been processed.</p>
  </div>
  <div style="padding:24px 40px;border-bottom:1px solid #e5e7eb;">
    <table style="width:100%;border-collapse:collapse;">
      <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Reference</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:700;text-align:right;">${reference}</td></tr>
      <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Hotel</td><td style="padding:8px 0;color:#111827;font-size:14px;text-align:right;">${hotelName}</td></tr>
      <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Guest</td><td style="padding:8px 0;color:#111827;font-size:14px;text-align:right;">${guestName}</td></tr>
      <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Amount</td><td style="padding:8px 0;color:#059669;font-size:18px;font-weight:700;text-align:right;">NZD $${displayAmount}</td></tr>
    </table>
  </div>
  <div style="padding:24px 40px;text-align:center;">
    <p style="color:#6b7280;font-size:13px;">A detailed booking confirmation will follow shortly.</p>
  </div>
  <div style="padding:24px 40px;background:#022c22;text-align:center;">
    <p style="margin:0;color:#a7f3d0;font-size:12px;">© ${new Date().getFullYear()} NZ Boost Travel. All rights reserved.</p>
  </div>
</div></body></html>`;

  try {
    const transporter = createTransporter();
    const info = await transporter.sendMail({ from: fromAddress(), to: guestEmail, subject, html });
    logEmail({ type: 'payment_success', recipient: guestEmail, booking_reference: reference, subject, status: 'sent' });
    console.log(`✅ Payment success email sent to ${guestEmail}:`, info.messageId);
    return info;
  } catch (err) {
    logEmail({ type: 'payment_success', recipient: guestEmail, booking_reference: reference, subject, status: 'failed', error_message: err.message });
    console.error(`⚠️ Payment success email failed for ${guestEmail}:`, err.message);
    throw err;
  }
}

// ─── Booking Confirmation Email ─────────────────────────
async function sendBookingConfirmation(booking) {
  if (isEmailAlreadySent('booking_confirmation', booking.guestEmail, booking.reference)) {
    console.log(`Booking confirmation already sent for ${booking.reference}, skipping.`);
    return null;
  }

  const extrasHtml = booking.extras && booking.extras.length > 0
    ? booking.extras.map(e => `<li style="padding:4px 0;color:#374151;">${e.name} — NZD $${e.price.toFixed(2)}</li>`).join('')
    : '<li style="padding:4px 0;color:#6b7280;">No extras selected</li>';

  const totalDisplay = typeof booking.totalAmount === 'number'
    ? (booking.totalAmount > 100 ? (booking.totalAmount / 100).toFixed(2) : booking.totalAmount.toFixed(2))
    : '0.00';

  const subject = `Booking Confirmed - ${booking.hotelName} | Ref: ${booking.reference}`;
  const htmlContent = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f0fdf4;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;">
    <div style="background:linear-gradient(135deg,#059669,#022c22);padding:32px 40px;text-align:center;">
      <h1 style="margin:0;color:#ffffff;font-size:24px;font-weight:300;letter-spacing:1px;">NZ <span style="font-weight:700;">Boost</span> Travel</h1>
      <p style="margin:8px 0 0;color:#a7f3d0;font-size:13px;">Premium New Zealand Accommodation</p>
    </div>
    <div style="background:#ecfdf5;padding:24px 40px;text-align:center;border-bottom:1px solid #d1fae5;">
      <div style="width:56px;height:56px;background:#059669;border-radius:50%;margin:0 auto 12px;display:flex;align-items:center;justify-content:center;"><span style="color:#fff;font-size:28px;">&#10003;</span></div>
      <h2 style="margin:0;color:#059669;font-size:22px;font-weight:600;">Booking Confirmed!</h2>
      <p style="margin:8px 0 0;color:#6b7280;font-size:14px;">Your accommodation has been successfully booked.</p>
    </div>
    <div style="padding:24px 40px;text-align:center;border-bottom:1px solid #e5e7eb;">
      <p style="margin:0;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:1px;">Booking Reference</p>
      <p style="margin:4px 0 0;color:#111827;font-size:24px;font-weight:700;letter-spacing:2px;">${booking.reference}</p>
    </div>
    <div style="padding:24px 40px;border-bottom:1px solid #e5e7eb;">
      <h3 style="margin:0 0 16px;color:#111827;font-size:16px;font-weight:600;">Accommodation Details</h3>
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;width:140px;">Hotel</td><td style="padding:8px 0;color:#111827;font-size:14px;font-weight:600;">${booking.hotelName}</td></tr>
        <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Room Type</td><td style="padding:8px 0;color:#111827;font-size:14px;">${booking.roomName || 'Standard Room'}</td></tr>
        <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Check-in</td><td style="padding:8px 0;color:#111827;font-size:14px;">${booking.checkIn || 'TBC'}</td></tr>
        <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Check-out</td><td style="padding:8px 0;color:#111827;font-size:14px;">${booking.checkOut || 'TBC'}</td></tr>
        <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Guests</td><td style="padding:8px 0;color:#111827;font-size:14px;">${booking.guests || '2 Adults'}</td></tr>
      </table>
    </div>
    <div style="padding:24px 40px;border-bottom:1px solid #e5e7eb;">
      <h3 style="margin:0 0 16px;color:#111827;font-size:16px;font-weight:600;">Guest Information</h3>
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;width:140px;">Name</td><td style="padding:8px 0;color:#111827;font-size:14px;">${booking.guestName}</td></tr>
        <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Email</td><td style="padding:8px 0;color:#111827;font-size:14px;">${booking.guestEmail}</td></tr>
        <tr><td style="padding:8px 0;color:#6b7280;font-size:14px;">Phone</td><td style="padding:8px 0;color:#111827;font-size:14px;">${booking.guestPhone || 'Not provided'}</td></tr>
      </table>
    </div>
    <div style="padding:24px 40px;border-bottom:1px solid #e5e7eb;">
      <h3 style="margin:0 0 12px;color:#111827;font-size:16px;font-weight:600;">Extras</h3>
      <ul style="margin:0;padding:0 0 0 20px;list-style:disc;">${extrasHtml}</ul>
    </div>
    ${booking.specialRequests ? `<div style="padding:24px 40px;border-bottom:1px solid #e5e7eb;"><h3 style="margin:0 0 8px;color:#111827;font-size:16px;font-weight:600;">Special Requests</h3><p style="margin:0;color:#374151;font-size:14px;line-height:1.5;">${booking.specialRequests}</p></div>` : ''}
    <div style="padding:24px 40px;background:#f9fafb;border-bottom:1px solid #e5e7eb;">
      <h3 style="margin:0 0 16px;color:#111827;font-size:16px;font-weight:600;">Payment Summary</h3>
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:6px 0;color:#6b7280;font-size:14px;">Room Rate</td><td style="padding:6px 0;color:#111827;font-size:14px;text-align:right;">NZD $${(booking.roomPrice || 0).toFixed(2)}</td></tr>
        ${booking.extrasTotal > 0 ? `<tr><td style="padding:6px 0;color:#6b7280;font-size:14px;">Extras</td><td style="padding:6px 0;color:#111827;font-size:14px;text-align:right;">NZD $${booking.extrasTotal.toFixed(2)}</td></tr>` : ''}
        <tr><td style="padding:6px 0;color:#6b7280;font-size:14px;">GST (15%)</td><td style="padding:6px 0;color:#111827;font-size:14px;text-align:right;">NZD $${(booking.gst || 0).toFixed(2)}</td></tr>
        <tr><td colspan="2" style="border-top:2px solid #059669;padding-top:12px;"></td></tr>
        <tr><td style="padding:6px 0;color:#059669;font-size:18px;font-weight:700;">Total Paid</td><td style="padding:6px 0;color:#059669;font-size:18px;font-weight:700;text-align:right;">NZD $${totalDisplay}</td></tr>
      </table>
    </div>
    <div style="padding:24px 40px;border-bottom:1px solid #e5e7eb;">
      <h3 style="margin:0 0 12px;color:#111827;font-size:16px;font-weight:600;">Important Information</h3>
      <ul style="margin:0;padding:0 0 0 20px;color:#6b7280;font-size:13px;line-height:1.8;">
        <li>Check-in time: 2:00 PM | Check-out time: 11:00 AM</li>
        <li>Free cancellation up to 24 hours before check-in</li>
        <li>Valid photo ID required at check-in</li>
        <li>For changes or cancellations, contact us with your booking reference</li>
      </ul>
    </div>
    <div style="padding:32px 40px;background:#022c22;text-align:center;">
      <h3 style="margin:0;color:#ffffff;font-size:16px;font-weight:300;">NZ <span style="font-weight:700;">Boost</span> Travel</h3>
      <p style="margin:8px 0 16px;color:#a7f3d0;font-size:12px;">Premium New Zealand Accommodation</p>
      <div style="margin:16px 0;">
        <a href="mailto:info@nzboosttravel.co.nz" style="color:#34d399;text-decoration:none;font-size:13px;">info@nzboosttravel.co.nz</a>
        <span style="color:#6b7280;margin:0 8px;">|</span>
        <a href="tel:+6421234567" style="color:#34d399;text-decoration:none;font-size:13px;">+64 21 234 567</a>
      </div>
      <p style="margin:16px 0 0;color:#6b7280;font-size:11px;">© ${new Date().getFullYear()} NZ Boost Travel. All rights reserved.</p>
    </div>
  </div>
</body></html>`;

  try {
    const transporter = createTransporter();
    const info = await transporter.sendMail({ from: fromAddress(), to: booking.guestEmail, subject, html: htmlContent });
    logEmail({ type: 'booking_confirmation', recipient: booking.guestEmail, booking_reference: booking.reference, subject, status: 'sent' });
    console.log('✅ Confirmation email sent:', info.messageId);
    return info;
  } catch (err) {
    logEmail({ type: 'booking_confirmation', recipient: booking.guestEmail, booking_reference: booking.reference, subject, status: 'failed', error_message: err.message });
    console.error('⚠️ Booking confirmation email failed:', err.message);
    throw err;
  }
}

module.exports = {
  sendWelcomeEmail,
  sendPaymentSuccessEmail,
  sendBookingConfirmation,
  isEmailAlreadySent,
  getAllEmailLogs,
};
