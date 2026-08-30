const express = require('express');
const store = require('../store');
const poller = require('../poller');

const router = express.Router();

function sanitize(routerConfig) {
  if (!routerConfig) return null;
  const { password, ...rest } = routerConfig;
  return { ...rest, hasPassword: Boolean(password) };
}

router.get('/', (req, res) => {
  const routers = store.listRouters().map((r) => ({
    ...sanitize(r),
    stats: poller.getCache(r.id),
  }));
  res.json(routers);
});

router.get('/:id', (req, res) => {
  const found = store.getRouter(req.params.id);
  if (!found) return res.status(404).json({ error: 'Router tidak ditemukan' });
  res.json({ ...sanitize(found), stats: poller.getCache(found.id) });
});

router.post('/', (req, res) => {
  const { name, host, port, user, password, useTLS, pollHotspot } = req.body || {};
  if (!name || !host || !user || password === undefined) {
    return res.status(400).json({ error: 'name, host, user, dan password wajib diisi' });
  }
  const created = store.addRouter({ name, host, port, user, password, useTLS, pollHotspot });
  poller.pollOne(created.id).catch(() => {});
  res.status(201).json(sanitize(created));
});

router.put('/:id', (req, res) => {
  const updated = store.updateRouter(req.params.id, req.body || {});
  if (!updated) return res.status(404).json({ error: 'Router tidak ditemukan' });
  poller.pollOne(updated.id).catch(() => {});
  res.json(sanitize(updated));
});

router.delete('/:id', (req, res) => {
  const ok = store.deleteRouter(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Router tidak ditemukan' });
  poller.forgetRouter(req.params.id);
  res.json({ ok: true });
});

router.post('/:id/test', async (req, res) => {
  const found = store.getRouter(req.params.id);
  if (!found) return res.status(404).json({ error: 'Router tidak ditemukan' });
  const result = await poller.pollOne(req.params.id);
  res.json(result);
});

module.exports = router;
