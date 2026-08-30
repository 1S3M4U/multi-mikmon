const express = require('express');
const poller = require('../poller');

const router = express.Router();

router.get('/', (req, res) => {
  res.json(poller.getAllCache());
});

router.get('/:id', (req, res) => {
  const stats = poller.getCache(req.params.id);
  if (!stats) return res.status(404).json({ error: 'Belum ada data untuk router ini' });
  res.json(stats);
});

module.exports = router;
