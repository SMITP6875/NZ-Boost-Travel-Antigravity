const db = require('./init');

const stmts = {
  create: db.prepare(`
    INSERT INTO users (name, email, password_hash, phone, role)
    VALUES (@name, @email, @password_hash, @phone, @role)
  `),
  findByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
  findById: db.prepare('SELECT id, name, email, phone, role, welcome_email_sent, created_at FROM users WHERE id = ?'),
  getAll: db.prepare('SELECT id, name, email, phone, role, welcome_email_sent, created_at FROM users ORDER BY created_at DESC'),
  count: db.prepare('SELECT COUNT(*) as count FROM users'),
  markWelcomeEmailSent: db.prepare('UPDATE users SET welcome_email_sent = 1 WHERE id = ?'),
  checkWelcomeEmail: db.prepare('SELECT welcome_email_sent FROM users WHERE id = ?'),
};

function createUser({ name, email, password_hash, phone = '', role = 'user' }) {
  try {
    const result = stmts.create.run({ name, email, password_hash, phone, role });
    return { id: result.lastInsertRowid, name, email, phone, role };
  } catch (err) {
    if (err.message.includes('UNIQUE constraint failed')) {
      throw new Error('An account with this email already exists');
    }
    throw err;
  }
}

function findUserByEmail(email) {
  return stmts.findByEmail.get(email);
}

function findUserById(id) {
  return stmts.findById.get(id);
}

function getAllUsers() {
  return stmts.getAll.all();
}

function getUserCount() {
  return stmts.count.get().count;
}

function markWelcomeEmailSent(userId) {
  try {
    stmts.markWelcomeEmailSent.run(userId);
    return true;
  } catch (err) {
    console.error('Failed to mark welcome email sent:', err.message);
    return false;
  }
}

function isWelcomeEmailSent(userId) {
  const row = stmts.checkWelcomeEmail.get(userId);
  return row ? row.welcome_email_sent === 1 : false;
}

module.exports = {
  createUser,
  findUserByEmail,
  findUserById,
  getAllUsers,
  getUserCount,
  markWelcomeEmailSent,
  isWelcomeEmailSent,
};
