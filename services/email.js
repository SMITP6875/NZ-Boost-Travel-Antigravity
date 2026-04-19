const nodemailer = require('nodemailer');

/**
 * Create reusable transporter
 */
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

/**
 * Send booking confirmation email
 * @param {Object} booking - Booking details
 */
async function sendBookingConfirmation(booking) {
  const transporter = createTransporter();

  const extrasHtml = booking.extras && booking.extras.length > 0
    ? booking.extras.map(e => `<li style="padding:4px 0;color:#374151;">${e.name} — NZD $${e.price.toFixed(2)}</li>`).join('')
    : '<li style="padding:4px 0;color:#6b7280;">No extras selected</li>';

  const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background-color:#f0fdf4;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;">
    
    <!-- Header -->
    <div style="background:linear-gradient(135deg,#059669,#022c22);padding:32px 40px;text-align:center;">
      <h1 style="margin:0;color:#ffffff;font-size:24px;font-weight:300;letter-spacing:1px;">
        NZ <span style="font-weight:700;">Boost</span> Travel
      </h1>
      <p style="margin:8px 0 0;color:#a7f3d0;font-size:13px;">Premium New Zealand Accommodation</p>
    </div>

    <!-- Success Banner -->
    <div style="background:#ecfdf5;padding:24px 40px;text-align:center;border-bottom:1px solid #d1fae5;">
      <div style="width:56px;height:56px;background:#059669;border-radius:50%;margin:0 auto 12px;display:flex;align-items:center;justify-content:center;">
        <span style="color:#fff;font-size:28px;">&#10003;</span>
      </div>
      <h2 style="margin:0;color:#059669;font-size:22px;font-weight:600;">Booking Confirmed!</h2>
      <p style="margin:8px 0 0;color:#6b7280;font-size:14px;">Your accommodation has been successfully booked.</p>
    </div>

    <!-- Booking Reference -->
    <div style="padding:24px 40px;text-align:center;border-bottom:1px solid #e5e7eb;">
      <p style="margin:0;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:1px;">Booking Reference</p>
      <p style="margin:4px 0 0;color:#111827;font-size:24px;font-weight:700;letter-spacing:2px;">${booking.reference}</p>
    </div>

    <!-- Hotel Details -->
    <div style="padding:24px 40px;border-bottom:1px solid #e5e7eb;">
      <h3 style="margin:0 0 16px;color:#111827;font-size:16px;font-weight:600;">Accommodation Details</h3>
      <table style="width:100%;border-collapse:collapse;">
        <tr>
          <td style="padding:8px 0;color:#6b7280;font-size:14px;width:140px;">Hotel</td>
          <td style="padding:8px 0;color:#111827;font-size:14px;font-weight:600;">${booking.hotelName}</td>
        </tr>
        <tr>
          <td style="padding:8px 0;color:#6b7280;font-size:14px;">Room Type</td>
          <td style="padding:8px 0;color:#111827;font-size:14px;">${booking.roomName || 'Standard Room'}</td>
        </tr>
        <tr>
          <td style="padding:8px 0;color:#6b7280;font-size:14px;">Check-in</td>
          <td style="padding:8px 0;color:#111827;font-size:14px;">${booking.checkIn || 'TBC'}</td>
        </tr>
        <tr>
          <td style="padding:8px 0;color:#6b7280;font-size:14px;">Check-out</td>
          <td style="padding:8px 0;color:#111827;font-size:14px;">${booking.checkOut || 'TBC'}</td>
        </tr>
        <tr>
          <td style="padding:8px 0;color:#6b7280;font-size:14px;">Guests</td>
          <td style="padding:8px 0;color:#111827;font-size:14px;">${booking.guests || '2 Adults'}</td>
        </tr>
      </table>
    </div>

    <!-- Guest Details -->
    <div style="padding:24px 40px;border-bottom:1px solid #e5e7eb;">
      <h3 style="margin:0 0 16px;color:#111827;font-size:16px;font-weight:600;">Guest Information</h3>
      <table style="width:100%;border-collapse:collapse;">
        <tr>
          <td style="padding:8px 0;color:#6b7280;font-size:14px;width:140px;">Name</td>
          <td style="padding:8px 0;color:#111827;font-size:14px;">${booking.guestName}</td>
        </tr>
        <tr>
          <td style="padding:8px 0;color:#6b7280;font-size:14px;">Email</td>
          <td style="padding:8px 0;color:#111827;font-size:14px;">${booking.guestEmail}</td>
        </tr>
        <tr>
          <td style="padding:8px 0;color:#6b7280;font-size:14px;">Phone</td>
          <td style="padding:8px 0;color:#111827;font-size:14px;">${booking.guestPhone || 'Not provided'}</td>
        </tr>
      </table>
    </div>

    <!-- Extras -->
    <div style="padding:24px 40px;border-bottom:1px solid #e5e7eb;">
      <h3 style="margin:0 0 12px;color:#111827;font-size:16px;font-weight:600;">Extras</h3>
      <ul style="margin:0;padding:0 0 0 20px;list-style:disc;">
        ${extrasHtml}
      </ul>
    </div>

    <!-- Price Summary -->
    <div style="padding:24px 40px;background:#f9fafb;border-bottom:1px solid #e5e7eb;">
      <h3 style="margin:0 0 16px;color:#111827;font-size:16px;font-weight:600;">Payment Summary</h3>
      <table style="width:100%;border-collapse:collapse;">
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Room Rate</td>
          <td style="padding:6px 0;color:#111827;font-size:14px;text-align:right;">NZD $${(booking.roomPrice || booking.totalAmount / 100).toFixed(2)}</td>
        </tr>
        ${booking.extrasTotal > 0 ? `
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">Extras</td>
          <td style="padding:6px 0;color:#111827;font-size:14px;text-align:right;">NZD $${booking.extrasTotal.toFixed(2)}</td>
        </tr>` : ''}
        <tr>
          <td style="padding:6px 0;color:#6b7280;font-size:14px;">GST (15%)</td>
          <td style="padding:6px 0;color:#111827;font-size:14px;text-align:right;">NZD $${(booking.gst || 0).toFixed(2)}</td>
        </tr>
        <tr>
          <td colspan="2" style="border-top:2px solid #059669;padding-top:12px;"></td>
        </tr>
        <tr>
          <td style="padding:6px 0;color:#059669;font-size:18px;font-weight:700;">Total Paid</td>
          <td style="padding:6px 0;color:#059669;font-size:18px;font-weight:700;text-align:right;">NZD $${(booking.totalAmount / 100).toFixed(2)}</td>
        </tr>
      </table>
    </div>

    <!-- Special Requests -->
    ${booking.specialRequests ? `
    <div style="padding:24px 40px;border-bottom:1px solid #e5e7eb;">
      <h3 style="margin:0 0 8px;color:#111827;font-size:16px;font-weight:600;">Special Requests</h3>
      <p style="margin:0;color:#374151;font-size:14px;line-height:1.5;">${booking.specialRequests}</p>
    </div>` : ''}

    <!-- Policies -->
    <div style="padding:24px 40px;border-bottom:1px solid #e5e7eb;">
      <h3 style="margin:0 0 12px;color:#111827;font-size:16px;font-weight:600;">Important Information</h3>
      <ul style="margin:0;padding:0 0 0 20px;color:#6b7280;font-size:13px;line-height:1.8;">
        <li>Check-in time: 2:00 PM | Check-out time: 11:00 AM</li>
        <li>Free cancellation up to 24 hours before check-in</li>
        <li>Valid photo ID required at check-in</li>
        <li>For changes or cancellations, contact us with your booking reference</li>
      </ul>
    </div>

    <!-- Footer -->
    <div style="padding:32px 40px;background:#022c22;text-align:center;">
      <h3 style="margin:0;color:#ffffff;font-size:16px;font-weight:300;">
        NZ <span style="font-weight:700;">Boost</span> Travel
      </h3>
      <p style="margin:8px 0 16px;color:#a7f3d0;font-size:12px;">Premium New Zealand Accommodation</p>
      <div style="margin:16px 0;">
        <a href="mailto:info@nzboosttravel.co.nz" style="color:#34d399;text-decoration:none;font-size:13px;">info@nzboosttravel.co.nz</a>
        <span style="color:#6b7280;margin:0 8px;">|</span>
        <a href="tel:+6421234567" style="color:#34d399;text-decoration:none;font-size:13px;">+64 21 234 567</a>
      </div>
      <p style="margin:16px 0 0;color:#6b7280;font-size:11px;">&copy; 2024 NZ Boost Travel. All rights reserved.</p>
    </div>

  </div>
</body>
</html>`;

  const mailOptions = {
    from: process.env.EMAIL_FROM || '"NZ Boost Travel" <noreply@nzboosttravel.co.nz>',
    to: booking.guestEmail,
    subject: `Booking Confirmed - ${booking.hotelName} | Ref: ${booking.reference}`,
    html: htmlContent,
  };

  const info = await transporter.sendMail(mailOptions);
  console.log('Confirmation email sent:', info.messageId);
  return info;
}

module.exports = { sendBookingConfirmation };
