const fs = require('fs');
const path = require('path');
const { nanoid } = require('nanoid');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'routers.json');

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '[]', 'utf8');
}

function readAll() {
  ensureDataFile();
  const raw = fs.readFileSync(DATA_FILE, 'utf8');
  try {
    return JSON.parse(raw);
  } catch (err) {
    return [];
  }
}

function writeAll(routers) {
  ensureDataFile();
  fs.writeFileSync(DATA_FILE, JSON.stringify(routers, null, 2), 'utf8');
}

function listRouters() {
  return readAll();
}

function getRouter(id) {
  return readAll().find((r) => r.id === id) || null;
}

function addRouter({ name, host, port, user, password, useTLS, pollHotspot }) {
  const routers = readAll();
  const router = {
    id: nanoid(10),
    name: String(name).trim(),
    host: String(host).trim(),
    port: port ? parseInt(port, 10) : useTLS ? 8729 : 8728,
    user: String(user).trim(),
    password: String(password),
    useTLS: Boolean(useTLS),
    pollHotspot: Boolean(pollHotspot),
    createdAt: new Date().toISOString(),
  };
  routers.push(router);
  writeAll(routers);
  return router;
}

function updateRouter(id, updates) {
  const routers = readAll();
  const idx = routers.findIndex((r) => r.id === id);
  if (idx === -1) return null;
  const current = routers[idx];
  const next = {
    ...current,
    name: updates.name !== undefined ? String(updates.name).trim() : current.name,
    host: updates.host !== undefined ? String(updates.host).trim() : current.host,
    port: updates.port !== undefined && updates.port !== '' ? parseInt(updates.port, 10) : current.port,
    user: updates.user !== undefined ? String(updates.user).trim() : current.user,
    password: updates.password ? String(updates.password) : current.password,
    useTLS: updates.useTLS !== undefined ? Boolean(updates.useTLS) : current.useTLS,
    pollHotspot: updates.pollHotspot !== undefined ? Boolean(updates.pollHotspot) : current.pollHotspot,
  };
  routers[idx] = next;
  writeAll(routers);
  return next;
}

function deleteRouter(id) {
  const routers = readAll();
  const next = routers.filter((r) => r.id !== id);
  const changed = next.length !== routers.length;
  if (changed) writeAll(next);
  return changed;
}

module.exports = {
  listRouters,
  getRouter,
  addRouter,
  updateRouter,
  deleteRouter,
};
