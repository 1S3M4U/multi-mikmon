const store = require('./store');
const config = require('./config');
const { fetchRouterStats } = require('./mikrotik');

const MAX_HISTORY = 30;

const cache = new Map();
const prevCounters = new Map();
let timer = null;

function getCache(routerId) {
  return cache.get(routerId) || null;
}

function getAllCache() {
  const result = {};
  for (const [id, val] of cache.entries()) result[id] = val;
  return result;
}

function computeRates(routerId, interfaces) {
  const now = Date.now();
  const prev = prevCounters.get(routerId);
  const prevMap = prev ? prev.interfaces : {};
  const elapsedSec = prev ? (now - prev.time) / 1000 : null;

  const withRates = interfaces.map((iface) => {
    const prevIface = prevMap[iface.name];
    let rxRate = 0;
    let txRate = 0;
    if (prevIface && elapsedSec && elapsedSec > 0) {
      const rxDelta = iface.rxByte - prevIface.rxByte;
      const txDelta = iface.txByte - prevIface.txByte;
      rxRate = rxDelta >= 0 ? rxDelta / elapsedSec : 0;
      txRate = txDelta >= 0 ? txDelta / elapsedSec : 0;
    }
    return { ...iface, rxRate, txRate };
  });

  const nextInterfaces = {};
  for (const iface of interfaces) {
    nextInterfaces[iface.name] = { rxByte: iface.rxByte, txByte: iface.txByte };
  }
  prevCounters.set(routerId, { time: now, interfaces: nextInterfaces });

  return withRates;
}

async function pollRouter(router) {
  const previous = cache.get(router.id);
  try {
    const stats = await fetchRouterStats(router, config.mikrotikTimeoutSec);
    const interfacesWithRates = computeRates(router.id, stats.interfaces);
    const activeInterfaces = interfacesWithRates.filter((i) => i.running && !i.disabled);
    const totalRxRate = activeInterfaces.reduce((sum, i) => sum + i.rxRate, 0);
    const totalTxRate = activeInterfaces.reduce((sum, i) => sum + i.txRate, 0);

    const history = (previous && previous.history) || [];
    const nextHistory = [...history, { t: Date.now(), rxRate: totalRxRate, txRate: totalTxRate }].slice(
      -MAX_HISTORY
    );

    cache.set(router.id, {
      id: router.id,
      name: router.name,
      host: router.host,
      status: 'online',
      lastError: null,
      lastUpdated: new Date().toISOString(),
      identity: stats.identity,
      resource: stats.resource,
      interfaces: interfacesWithRates,
      hotspotActiveCount: stats.hotspotActiveCount,
      totalRxRate,
      totalTxRate,
      history: nextHistory,
    });
  } catch (err) {
    cache.set(router.id, {
      id: router.id,
      name: router.name,
      host: router.host,
      status: 'offline',
      lastError: err && err.message ? err.message : String(err),
      lastUpdated: new Date().toISOString(),
      identity: null,
      resource: null,
      interfaces: [],
      hotspotActiveCount: null,
      totalRxRate: 0,
      totalTxRate: 0,
      history: (previous && previous.history) || [],
    });
  }
}

async function pollOne(id) {
  const router = store.getRouter(id);
  if (!router) return null;
  await pollRouter(router);
  return cache.get(id);
}

async function pollAllOnce() {
  const routers = store.listRouters();
  const activeIds = new Set(routers.map((r) => r.id));
  for (const id of Array.from(cache.keys())) {
    if (!activeIds.has(id)) {
      cache.delete(id);
      prevCounters.delete(id);
    }
  }
  await Promise.all(routers.map((router) => pollRouter(router)));
}

function start() {
  if (timer) return;
  pollAllOnce().catch((err) => console.error('Gagal polling router:', err.message));
  timer = setInterval(() => {
    pollAllOnce().catch((err) => console.error('Gagal polling router:', err.message));
  }, config.pollIntervalMs);
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

function forgetRouter(id) {
  cache.delete(id);
  prevCounters.delete(id);
}

module.exports = { start, stop, getCache, getAllCache, pollAllOnce, pollOne, forgetRouter };
