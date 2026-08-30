const { RouterOSAPI } = require('node-routeros');

function toBool(value) {
  return value === 'true' || value === true;
}

function toInt(value) {
  if (value === undefined || value === null) return null;
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? null : n;
}

async function fetchRouterStats(router, timeoutSec) {
  const conn = new RouterOSAPI({
    host: router.host,
    user: router.user,
    password: router.password,
    port: router.port,
    timeout: timeoutSec,
    tls: router.useTLS ? {} : undefined,
  });

  try {
    await conn.connect();

    const [identityRows, resourceRows, interfaceRows] = await Promise.all([
      conn.write('/system/identity/print'),
      conn.write('/system/resource/print'),
      conn.write('/interface/print'),
    ]);

    let hotspotActiveCount = null;
    if (router.pollHotspot) {
      try {
        const hotspotRows = await conn.write('/ip/hotspot/active/print');
        hotspotActiveCount = hotspotRows.length;
      } catch (err) {
        hotspotActiveCount = null;
      }
    }

    const identity = identityRows[0] ? identityRows[0].name : router.name;
    const resource = resourceRows[0] || {};
    const interfaces = interfaceRows.map((row) => ({
      name: row.name,
      type: row.type || null,
      running: toBool(row.running),
      disabled: toBool(row.disabled),
      rxByte: toInt(row['rx-byte']) || 0,
      txByte: toInt(row['tx-byte']) || 0,
    }));

    return {
      identity,
      resource: {
        uptime: resource.uptime || null,
        version: resource.version || null,
        boardName: resource['board-name'] || null,
        cpuLoad: toInt(resource['cpu-load']),
        freeMemory: toInt(resource['free-memory']),
        totalMemory: toInt(resource['total-memory']),
      },
      interfaces,
      hotspotActiveCount,
    };
  } finally {
    try {
      conn.close();
    } catch (err) {
      // koneksi mungkin sudah gagal/tertutup, aman diabaikan
    }
  }
}

module.exports = { fetchRouterStats };
