const db = require('./init');

const stmts = {
  create: db.prepare(`
    INSERT INTO payments (booking_id, stripe_session_id, stripe_payment_intent,
      payment_status, amount, currency, receipt_email)
    VALUES (@booking_id, @stripe_session_id, @stripe_payment_intent,
      @payment_status, @amount, @currency, @receipt_email)
  `),
  findBySessionId: db.prepare('SELECT * FROM payments WHERE stripe_session_id = ?'),
  findByBookingId: db.prepare('SELECT * FROM payments WHERE booking_id = ?'),
  getAll: db.prepare(`
    SELECT p.*, b.reference as booking_reference, b.hotel_name, b.guest_name
    FROM payments p
    LEFT JOIN bookings b ON p.booking_id = b.id
    ORDER BY p.created_at DESC
  `),
  updateStatus: db.prepare('UPDATE payments SET payment_status = ?, stripe_payment_intent = ? WHERE id = ?'),
  count: db.prepare('SELECT COUNT(*) as count FROM payments'),
  totalAmount: db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE payment_status = 'paid'`),
};

function createPayment(data) {
  const result = stmts.create.run({
    booking_id: data.booking_id || null,
    stripe_session_id: data.stripe_session_id || '',
    stripe_payment_intent: data.stripe_payment_intent || '',
    payment_status: data.payment_status || 'pending',
    amount: data.amount || 0,
    currency: data.currency || 'nzd',
    receipt_email: data.receipt_email || '',
  });
  return { id: result.lastInsertRowid };
}

function getPaymentBySessionId(sessionId) {
  return stmts.findBySessionId.get(sessionId);
}

function getPaymentsByBookingId(bookingId) {
  return stmts.findByBookingId.all(bookingId);
}

function getAllPayments() {
  return stmts.getAll.all();
}

function updatePaymentStatus(id, status, paymentIntent) {
  return stmts.updateStatus.run(status, paymentIntent || '', id);
}

function getPaymentCount() {
  return stmts.count.get().count;
}

function getTotalPaidAmount() {
  return stmts.totalAmount.get().total;
}

module.exports = {
  createPayment, getPaymentBySessionId, getPaymentsByBookingId,
  getAllPayments, updatePaymentStatus, getPaymentCount, getTotalPaidAmount,
};
