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
  updateStatus: db.prepare(`
    UPDATE payments 
    SET payment_status = ?, stripe_payment_intent = ?, updated_at = datetime('now') 
    WHERE id = ?
  `),
  updateStatusBySessionId: db.prepare(`
    UPDATE payments 
    SET payment_status = ?, stripe_payment_intent = ?, updated_at = datetime('now') 
    WHERE stripe_session_id = ?
  `),
  count: db.prepare('SELECT COUNT(*) as count FROM payments'),
  totalAmount: db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE payment_status = 'paid'`),

  // Payment status history
  createHistory: db.prepare(`
    INSERT INTO payment_status_history (payment_id, old_status, new_status, reason)
    VALUES (@payment_id, @old_status, @new_status, @reason)
  `),
  getHistory: db.prepare(`
    SELECT * FROM payment_status_history 
    WHERE payment_id = ? 
    ORDER BY changed_at ASC
  `),
  getAllHistory: db.prepare(`
    SELECT psh.*, p.stripe_session_id, p.amount, p.receipt_email,
           b.reference as booking_reference, b.hotel_name
    FROM payment_status_history psh
    LEFT JOIN payments p ON psh.payment_id = p.id
    LEFT JOIN bookings b ON p.booking_id = b.id
    ORDER BY psh.changed_at DESC
    LIMIT 200
  `),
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

  // Log initial status
  const paymentId = result.lastInsertRowid;
  try {
    stmts.createHistory.run({
      payment_id: paymentId,
      old_status: '',
      new_status: data.payment_status || 'pending',
      reason: 'Payment created',
    });
  } catch (err) {
    console.error('Failed to log payment status history:', err.message);
  }

  return { id: paymentId };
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

function updatePaymentStatus(id, status, paymentIntent, reason = '') {
  // Get current status for history
  const current = db.prepare('SELECT payment_status FROM payments WHERE id = ?').get(id);
  const oldStatus = current ? current.payment_status : '';

  // Skip if status hasn't changed
  if (oldStatus === status) return;

  stmts.updateStatus.run(status, paymentIntent || '', id);

  // Log status change
  try {
    stmts.createHistory.run({
      payment_id: id,
      old_status: oldStatus,
      new_status: status,
      reason: reason || `Status changed to ${status}`,
    });
  } catch (err) {
    console.error('Failed to log payment status change:', err.message);
  }
}

function updatePaymentStatusBySessionId(sessionId, status, paymentIntent, reason = '') {
  const payment = stmts.findBySessionId.get(sessionId);
  if (!payment) return;

  // Skip if status hasn't changed
  if (payment.payment_status === status) return;

  stmts.updateStatusBySessionId.run(status, paymentIntent || '', sessionId);

  // Log status change
  try {
    stmts.createHistory.run({
      payment_id: payment.id,
      old_status: payment.payment_status,
      new_status: status,
      reason: reason || `Status changed to ${status}`,
    });
  } catch (err) {
    console.error('Failed to log payment status change:', err.message);
  }
}

function getPaymentCount() {
  return stmts.count.get().count;
}

function getTotalPaidAmount() {
  return stmts.totalAmount.get().total;
}

function getPaymentStatusHistory(paymentId) {
  return stmts.getHistory.all(paymentId);
}

function getAllPaymentStatusHistory() {
  return stmts.getAllHistory.all();
}

module.exports = {
  createPayment,
  getPaymentBySessionId,
  getPaymentsByBookingId,
  getAllPayments,
  updatePaymentStatus,
  updatePaymentStatusBySessionId,
  getPaymentCount,
  getTotalPaidAmount,
  getPaymentStatusHistory,
  getAllPaymentStatusHistory,
};
