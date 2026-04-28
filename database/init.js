const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'data', 'nzboost.db');

const db = new Database(DB_PATH);

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ─── Create Tables ──────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    phone TEXT DEFAULT '',
    role TEXT DEFAULT 'user',
    welcome_email_sent INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reference TEXT NOT NULL UNIQUE,
    user_id INTEGER,
    hotel_id TEXT NOT NULL,
    hotel_name TEXT NOT NULL,
    room_name TEXT DEFAULT 'Standard Room',
    room_price REAL DEFAULT 0,
    check_in TEXT,
    check_out TEXT,
    guests TEXT DEFAULT '2 Adults',
    extras_json TEXT DEFAULT '[]',
    extras_total REAL DEFAULT 0,
    gst REAL DEFAULT 0,
    total_amount REAL DEFAULT 0,
    special_requests TEXT DEFAULT '',
    guest_name TEXT NOT NULL,
    guest_email TEXT NOT NULL,
    guest_phone TEXT DEFAULT '',
    status TEXT DEFAULT 'pending',
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER,
    stripe_session_id TEXT UNIQUE,
    stripe_payment_intent TEXT,
    payment_status TEXT DEFAULT 'pending',
    amount REAL DEFAULT 0,
    currency TEXT DEFAULT 'nzd',
    receipt_email TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT '',
    FOREIGN KEY (booking_id) REFERENCES bookings(id)
  );

  CREATE TABLE IF NOT EXISTS signin_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    email TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'success',
    ip_address TEXT DEFAULT '',
    user_agent TEXT DEFAULT '',
    failure_reason TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS payment_status_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    payment_id INTEGER NOT NULL,
    old_status TEXT DEFAULT '',
    new_status TEXT NOT NULL,
    reason TEXT DEFAULT '',
    changed_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (payment_id) REFERENCES payments(id)
  );

  CREATE TABLE IF NOT EXISTS email_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    recipient TEXT NOT NULL,
    booking_reference TEXT DEFAULT '',
    subject TEXT DEFAULT '',
    status TEXT DEFAULT 'sent',
    error_message TEXT DEFAULT '',
    sent_at TEXT DEFAULT (datetime('now'))
  );
`);

// ─── Safe ALTER TABLE for existing databases ────────────
// Add columns that might not exist in older databases
const safeAlterStatements = [
  `ALTER TABLE users ADD COLUMN welcome_email_sent INTEGER DEFAULT 0`,
  `ALTER TABLE payments ADD COLUMN updated_at TEXT DEFAULT ''`,
];

for (const stmt of safeAlterStatements) {
  try {
    db.exec(stmt);
  } catch (err) {
    // Column already exists — safe to ignore
    if (!err.message.includes('duplicate column')) {
      console.warn('ALTER TABLE warning:', err.message);
    }
  }
}

// ─── Create Indexes for Performance ─────────────────────
const indexStatements = [
  `CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON bookings(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_bookings_reference ON bookings(reference)`,
  `CREATE INDEX IF NOT EXISTS idx_bookings_email ON bookings(guest_email)`,
  `CREATE INDEX IF NOT EXISTS idx_payments_session ON payments(stripe_session_id)`,
  `CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments(booking_id)`,
  `CREATE INDEX IF NOT EXISTS idx_signin_logs_email ON signin_logs(email)`,
  `CREATE INDEX IF NOT EXISTS idx_email_logs_type_recipient ON email_logs(type, recipient)`,
  `CREATE INDEX IF NOT EXISTS idx_email_logs_booking ON email_logs(booking_reference)`,
];

for (const stmt of indexStatements) {
  try {
    db.exec(stmt);
  } catch (err) {
    console.warn('Index creation warning:', err.message);
  }
}

console.log('✅ Database initialized at', DB_PATH);

module.exports = db;
