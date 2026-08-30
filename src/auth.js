const config = require('./config');

function login(username, password) {
  return username === config.adminUser && password === config.adminPassword;
}

function requireAuth(req, res, next) {
  if (req.session && req.session.authenticated) return next();
  return res.status(401).json({ error: 'Belum login' });
}

module.exports = { login, requireAuth };
