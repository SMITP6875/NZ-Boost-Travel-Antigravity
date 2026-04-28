const db = require('./init');

const stmts = {
  create: db.prepare(`
    INSERT INTO signin_logs (user_id, email, status, ip_address, user_agent, failure_reason)
    VALUES (@user_id, @email, @status, @ip_address, @user_agent, @failure_reason)
  `),
  findByEmail: db.prepare('SELECT * FROM signin_logs WHERE email = ? ORDER BY created_at DESC LIMIT 100'),
  getAll: db.prepare('SELECT * FROM signin_logs ORDER BY created_at DESC LIMIT 500'),
  getRecent: db.prepare('SELECT * FROM signin_logs ORDER BY created_at DESC LIMIT ?'),
  countByStatus: db.prepare('SELECT status, COUNT(*) as count FROM signin_logs GROUP BY status'),
  getFailedRecent: db.prepare(`
    SELECT * FROM signin_logs 
    WHERE status = 'failed' AND created_at >= datetime('now', '-24 hours') 
    ORDER BY created_at DESC
  `),
};

function createSigninLog({ user_id = null, email, status = 'success', ip_address = '', user_agent = '', failure_reason = '' }) {
  try {
    const result = stmts.create.run({
      user_id,
      email,
      status,
      ip_address: ip_address || '',
      user_agent: (user_agent || '').substring(0, 500), // Truncate long UAs
      failure_reason: failure_reason || '',
    });
    return { id: result.lastInsertRowid };
  } catch (err) {
    console.error('Failed to create signin log:', err.message);
    return null;
  }
}

function getSigninLogsByEmail(email) {
  return stmts.findByEmail.all(email);
}

function getAllSigninLogs() {
  return stmts.getAll.all();
}

function getRecentSigninLogs(limit = 50) {
  return stmts.getRecent.all(limit);
}

function getSigninStatusCounts() {
  return stmts.countByStatus.all();
}

function getRecentFailedLogins() {
  return stmts.getFailedRecent.all();
}

module.exports = {
  createSigninLog,
  getSigninLogsByEmail,
  getAllSigninLogs,
  getRecentSigninLogs,
  getSigninStatusCounts,
  getRecentFailedLogins,
};
