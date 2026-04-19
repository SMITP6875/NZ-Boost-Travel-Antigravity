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
    FOREIGN KEY (booking_id) REFERENCES bookings(id)
  );
`);

console.log('✅ Database initialized at', DB_PATH);

module.exports = db;
