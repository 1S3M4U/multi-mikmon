(function () {
  'use strict';

  const REFRESH_MS = 5000;

  const el = {
    loginScreen: document.getElementById('login-screen'),
    dashboardScreen: document.getElementById('dashboard-screen'),
    loginForm: document.getElementById('login-form'),
    loginUsername: document.getElementById('login-username'),
    loginPassword: document.getElementById('login-password'),
    loginError: document.getElementById('login-error'),
    whoami: document.getElementById('whoami'),
    btnLogout: document.getElementById('btn-logout'),
    btnAddRouter: document.getElementById('btn-add-router'),
    btnAddRouterEmpty: document.getElementById('btn-add-router-empty'),
    routerGrid: document.getElementById('router-grid'),
    emptyState: document.getElementById('empty-state'),
    pollInfo: document.getElementById('poll-info'),
    modal: document.getElementById('router-modal'),
    modalTitle: document.getElementById('modal-title'),
    modalError: document.getElementById('modal-error'),
    routerForm: document.getElementById('router-form'),
    fieldId: document.getElementById('router-id'),
    fieldName: document.getElementById('field-name'),
    fieldHost: document.getElementById('field-host'),
    fieldPort: document.getElementById('field-port'),
    fieldUser: document.getElementById('field-user'),
    fieldPassword: document.getElementById('field-password'),
    fieldTls: document.getElementById('field-tls'),
    fieldHotspot: document.getElementById('field-hotspot'),
    btnCancelModal: document.getElementById('btn-cancel-modal'),
  };

  let refreshTimer = null;

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function api(path, options) {
    const res = await fetch(path, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    let data = null;
    try {
      data = await res.json();
    } catch (err) {
      data = null;
    }
    if (!res.ok) {
      const message = (data && data.error) || `Request gagal (${res.status})`;
      const err = new Error(message);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function formatBitsPerSec(bytesPerSec) {
    const bits = (bytesPerSec || 0) * 8;
    if (bits >= 1_000_000_000) return (bits / 1_000_000_000).toFixed(2) + ' Gbps';
    if (bits >= 1_000_000) return (bits / 1_000_000).toFixed(2) + ' Mbps';
    if (bits >= 1_000) return (bits / 1_000).toFixed(1) + ' Kbps';
    return Math.round(bits) + ' bps';
  }

  function formatBytesToMB(bytes) {
    if (bytes === null || bytes === undefined) return '-';
    return (bytes / (1024 * 1024)).toFixed(0) + ' MB';
  }

  function formatTimeAgo(iso) {
    if (!iso) return '-';
    const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
    if (diffSec < 5) return 'baru saja';
    if (diffSec < 60) return `${diffSec}d lalu`;
    return `${Math.round(diffSec / 60)}m lalu`;
  }

  function drawSparkline(canvas, history, colorRx, colorTx) {
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 300;
    const height = canvas.clientHeight || 46;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    if (!history || history.length < 2) return;

    const allValues = history.flatMap((h) => [h.rxRate, h.txRate]);
    const max = Math.max(...allValues, 1);

    function plot(key, color) {
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      history.forEach((point, i) => {
        const x = (i / (history.length - 1)) * width;
        const y = height - (point[key] / max) * (height - 4) - 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    plot('rxRate', colorRx);
    plot('txRate', colorTx);
  }

  function cpuBarClass(cpuLoad) {
    if (cpuLoad === null || cpuLoad === undefined) return '';
    if (cpuLoad >= 85) return 'crit';
    if (cpuLoad >= 60) return 'warn';
    return '';
  }

  function renderCard(routerItem) {
    const stats = routerItem.stats;
    const status = stats ? stats.status : 'unknown';
    const statusLabel = status === 'online' ? 'Online' : status === 'offline' ? 'Offline' : 'Menunggu';

    const cpuLoad = stats && stats.resource ? stats.resource.cpuLoad : null;
    const freeMem = stats && stats.resource ? stats.resource.freeMemory : null;
    const totalMem = stats && stats.resource ? stats.resource.totalMemory : null;
    const usedMemPct =
      freeMem !== null && totalMem ? Math.round(((totalMem - freeMem) / totalMem) * 100) : null;

    const totalRx = stats ? stats.totalRxRate : 0;
    const totalTx = stats ? stats.totalTxRate : 0;

    const interfaces = (stats && stats.interfaces) || [];
    const ifaceRows = interfaces
      .map(
        (iface) => `
        <tr class="${iface.running && !iface.disabled ? '' : 'iface-off'}">
          <td>${escapeHtml(iface.name)}</td>
          <td>${iface.disabled ? 'disabled' : iface.running ? 'up' : 'down'}</td>
          <td>${formatBitsPerSec(iface.rxRate)}</td>
          <td>${formatBitsPerSec(iface.txRate)}</td>
        </tr>`
      )
      .join('');

    const hotspotRow =
      routerItem.pollHotspot && stats && stats.hotspotActiveCount !== null && stats.hotspotActiveCount !== undefined
        ? `<div class="metric"><div class="metric-label">User Hotspot Aktif</div><div class="metric-value">${stats.hotspotActiveCount}</div></div>`
        : '';

    return `
    <div class="router-card" data-id="${routerItem.id}">
      <div class="card-head">
        <div class="card-title">
          <span class="name">${escapeHtml(routerItem.name)}</span>
          <span class="host">${escapeHtml(routerItem.host)}:${routerItem.port}${routerItem.useTLS ? ' (TLS)' : ''}</span>
        </div>
        <span class="status-badge ${status}"><span class="status-dot"></span>${statusLabel}</span>
      </div>

      ${
        status === 'offline' && stats && stats.lastError
          ? `<div class="card-error">${escapeHtml(stats.lastError)}</div>`
          : ''
      }

      <div class="metric-row">
        <div class="metric">
          <div class="metric-label">CPU</div>
          <div class="metric-value">${cpuLoad !== null && cpuLoad !== undefined ? cpuLoad + '%' : '-'}</div>
          <div class="bar-track"><div class="bar-fill ${cpuBarClass(cpuLoad)}" style="width:${cpuLoad || 0}%"></div></div>
        </div>
        <div class="metric">
          <div class="metric-label">Memori</div>
          <div class="metric-value">${usedMemPct !== null ? usedMemPct + '%' : '-'}</div>
          <div class="bar-track"><div class="bar-fill ${cpuBarClass(usedMemPct)}" style="width:${usedMemPct || 0}%"></div></div>
        </div>
      </div>

      <div class="metric-row">
        <div class="metric">
          <div class="metric-label">Uptime</div>
          <div class="metric-value">${(stats && stats.resource && stats.resource.uptime) || '-'}</div>
        </div>
        ${hotspotRow}
      </div>

      <div class="sparkline-wrap">
        <canvas class="sparkline" data-id="${routerItem.id}"></canvas>
      </div>
      <div class="rate-row">
        <span class="down">&#8595; ${formatBitsPerSec(totalRx)}</span>
        <span class="up">&#8593; ${formatBitsPerSec(totalTx)}</span>
        <span style="margin-left:auto;color:var(--text-dim);font-size:12px;">${formatTimeAgo(stats && stats.lastUpdated)}</span>
      </div>

      ${
        interfaces.length
          ? `<details class="iface-details">
              <summary>${interfaces.length} interface</summary>
              <table class="iface-table">
                <thead><tr><th>Interface</th><th>Status</th><th>RX</th><th>TX</th></tr></thead>
                <tbody>${ifaceRows}</tbody>
              </table>
            </details>`
          : ''
      }

      <div class="card-actions">
        <button class="btn btn-small" data-action="test" data-id="${routerItem.id}">Test</button>
        <button class="btn btn-small" data-action="edit" data-id="${routerItem.id}">Edit</button>
        <button class="btn btn-small btn-danger" data-action="delete" data-id="${routerItem.id}">Hapus</button>
      </div>
    </div>`;
  }

  let lastRouters = [];

  function render(routers) {
    lastRouters = routers;
    el.emptyState.classList.toggle('hidden', routers.length > 0);
    el.routerGrid.classList.toggle('hidden', routers.length === 0);
    el.routerGrid.innerHTML = routers.map(renderCard).join('');

    routers.forEach((r) => {
      const canvas = el.routerGrid.querySelector(`canvas.sparkline[data-id="${r.id}"]`);
      if (canvas && r.stats && r.stats.history) {
        drawSparkline(canvas, r.stats.history, '#35c98f', '#4f8cff');
      }
    });

    el.pollInfo.textContent = `Terakhir dimuat: ${new Date().toLocaleTimeString('id-ID')}`;
  }

  async function loadRouters() {
    try {
      const routers = await api('/api/routers');
      render(routers);
    } catch (err) {
      if (err.status === 401) {
        stopRefresh();
        showLogin();
      }
    }
  }

  function startRefresh() {
    stopRefresh();
    loadRouters();
    refreshTimer = setInterval(loadRouters, REFRESH_MS);
  }

  function stopRefresh() {
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = null;
  }

  function showLogin() {
    el.loginScreen.classList.remove('hidden');
    el.dashboardScreen.classList.add('hidden');
  }

  function showDashboard(username) {
    el.loginScreen.classList.add('hidden');
    el.dashboardScreen.classList.remove('hidden');
    el.whoami.textContent = username ? `Masuk sebagai ${username}` : '';
    startRefresh();
  }

  function openModal(routerItem) {
    el.modalError.classList.add('hidden');
    el.routerForm.reset();
    if (routerItem) {
      el.modalTitle.textContent = 'Edit Router';
      el.fieldId.value = routerItem.id;
      el.fieldName.value = routerItem.name;
      el.fieldHost.value = routerItem.host;
      el.fieldPort.value = routerItem.port;
      el.fieldUser.value = routerItem.user;
      el.fieldPassword.value = '';
      el.fieldPassword.placeholder = '(kosongkan jika tidak diubah)';
      el.fieldTls.checked = Boolean(routerItem.useTLS);
      el.fieldHotspot.checked = Boolean(routerItem.pollHotspot);
    } else {
      el.modalTitle.textContent = 'Tambah Router';
      el.fieldId.value = '';
      el.fieldPort.value = '';
      el.fieldPassword.placeholder = 'password';
    }
    el.modal.classList.remove('hidden');
    el.fieldName.focus();
  }

  function closeModal() {
    el.modal.classList.add('hidden');
  }

  el.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    el.loginError.classList.add('hidden');
    try {
      const result = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: el.loginUsername.value,
          password: el.loginPassword.value,
        }),
      });
      el.loginPassword.value = '';
      showDashboard(result.username);
    } catch (err) {
      el.loginError.textContent = err.message;
      el.loginError.classList.remove('hidden');
    }
  });

  el.btnLogout.addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    stopRefresh();
    showLogin();
  });

  el.btnAddRouter.addEventListener('click', () => openModal(null));
  el.btnAddRouterEmpty.addEventListener('click', () => openModal(null));
  el.btnCancelModal.addEventListener('click', closeModal);
  el.modal.addEventListener('click', (e) => {
    if (e.target === el.modal) closeModal();
  });

  el.routerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    el.modalError.classList.add('hidden');
    const id = el.fieldId.value;
    const payload = {
      name: el.fieldName.value.trim(),
      host: el.fieldHost.value.trim(),
      port: el.fieldPort.value ? parseInt(el.fieldPort.value, 10) : undefined,
      user: el.fieldUser.value.trim(),
      useTLS: el.fieldTls.checked,
      pollHotspot: el.fieldHotspot.checked,
    };
    if (el.fieldPassword.value) payload.password = el.fieldPassword.value;
    if (!id && !payload.password) {
      el.modalError.textContent = 'Password wajib diisi untuk router baru';
      el.modalError.classList.remove('hidden');
      return;
    }
    try {
      if (id) {
        await api(`/api/routers/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await api('/api/routers', { method: 'POST', body: JSON.stringify(payload) });
      }
      closeModal();
      loadRouters();
    } catch (err) {
      el.modalError.textContent = err.message;
      el.modalError.classList.remove('hidden');
    }
  });

  el.routerGrid.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.action;

    if (action === 'edit') {
      const routerItem = lastRouters.find((r) => r.id === id);
      if (routerItem) openModal(routerItem);
      return;
    }

    if (action === 'delete') {
      const routerItem = lastRouters.find((r) => r.id === id);
      const label = routerItem ? routerItem.name : 'router ini';
      if (!confirm(`Hapus ${label}? Tindakan ini tidak bisa dibatalkan.`)) return;
      await api(`/api/routers/${id}`, { method: 'DELETE' }).catch((err) => alert(err.message));
      loadRouters();
      return;
    }

    if (action === 'test') {
      btn.disabled = true;
      btn.textContent = 'Menguji...';
      try {
        await api(`/api/routers/${id}/test`, { method: 'POST' });
      } catch (err) {
        // status akan terlihat pada kartu setelah refresh
      }
      await loadRouters();
    }
  });

  async function init() {
    try {
      const session = await api('/api/auth/session');
      if (session.authenticated) {
        showDashboard(session.username);
      } else {
        showLogin();
      }
    } catch (err) {
      showLogin();
    }
  }

  init();
})();
