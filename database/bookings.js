const db = require('./init');

const stmts = {
  create: db.prepare(`
    INSERT INTO bookings (reference, user_id, hotel_id, hotel_name, room_name, room_price,
      check_in, check_out, guests, extras_json, extras_total, gst, total_amount,
      special_requests, guest_name, guest_email, guest_phone, status)
    VALUES (@reference, @user_id, @hotel_id, @hotel_name, @room_name, @room_price,
      @check_in, @check_out, @guests, @extras_json, @extras_total, @gst, @total_amount,
      @special_requests, @guest_name, @guest_email, @guest_phone, @status)
  `),
  findByRef: db.prepare('SELECT * FROM bookings WHERE reference = ?'),
  findByUserId: db.prepare('SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC'),
  findByEmail: db.prepare('SELECT * FROM bookings WHERE guest_email = ? ORDER BY created_at DESC'),
  getAll: db.prepare('SELECT * FROM bookings ORDER BY created_at DESC'),
  updateStatus: db.prepare('UPDATE bookings SET status = ? WHERE id = ?'),
  count: db.prepare('SELECT COUNT(*) as count FROM bookings'),
  recentCount: db.prepare(`SELECT COUNT(*) as count FROM bookings WHERE created_at >= datetime('now', '-30 days')`),
  totalRevenue: db.prepare(`SELECT COALESCE(SUM(total_amount), 0) as total FROM bookings WHERE status = 'confirmed'`),
};

function createBooking(data) {
  const result = stmts.create.run({
    reference: data.reference,
    user_id: data.user_id || null,
    hotel_id: data.hotel_id || '',
    hotel_name: data.hotel_name,
    room_name: data.room_name || 'Standard Room',
    room_price: data.room_price || 0,
    check_in: data.check_in || '',
    check_out: data.check_out || '',
    guests: data.guests || '2 Adults',
    extras_json: data.extras_json || '[]',
    extras_total: data.extras_total || 0,
    gst: data.gst || 0,
    total_amount: data.total_amount || 0,
    special_requests: data.special_requests || '',
    guest_name: data.guest_name,
    guest_email: data.guest_email,
    guest_phone: data.guest_phone || '',
    status: data.status || 'pending',
  });
  return { id: result.lastInsertRowid, reference: data.reference };
}

function getBookingByReference(reference) {
  return stmts.findByRef.get(reference);
}

function getBookingsByUserId(userId) {
  return stmts.findByUserId.all(userId);
}

function getBookingsByEmail(email) {
  return stmts.findByEmail.all(email);
}

function getAllBookings() {
  return stmts.getAll.all();
}

function updateBookingStatus(id, status) {
  return stmts.updateStatus.run(status, id);
}

function getBookingCount() {
  return stmts.count.get().count;
}

function getRecentBookingCount() {
  return stmts.recentCount.get().count;
}

function getTotalRevenue() {
  return stmts.totalRevenue.get().total;
}

module.exports = {
  createBooking, getBookingByReference, getBookingsByUserId,
  getBookingsByEmail, getAllBookings, updateBookingStatus,
  getBookingCount, getRecentBookingCount, getTotalRevenue,
};
