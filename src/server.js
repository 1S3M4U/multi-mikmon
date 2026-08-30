const path = require('path');
const express = require('express');
const session = require('express-session');
const config = require('./config');
const { requireAuth } = require('./auth');
const authRoutes = require('./routes/auth');
const routerRoutes = require('./routes/routers');
const statsRoutes = require('./routes/stats');
const poller = require('./poller');

const app = express();

app.use(express.json());
app.use(
  session({
    name: 'mikmon.sid',
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      maxAge: 1000 * 60 * 60 * 12,
    },
  })
);

app.use('/api/auth', authRoutes);
app.use('/api/routers', requireAuth, routerRoutes);
app.use('/api/stats', requireAuth, statsRoutes);

app.use(express.static(path.join(__dirname, '..', 'public')));

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Terjadi kesalahan pada server' });
});

app.listen(config.port, () => {
  console.log(`multi-mikmon berjalan di http://localhost:${config.port}`);
  poller.start();
});

process.on('SIGTERM', () => {
  poller.stop();
  process.exit(0);
});
process.on('SIGINT', () => {
  poller.stop();
  process.exit(0);
});
