# multi-mikmon

Dashboard web untuk memonitor **beberapa router MikroTik sekaligus** secara real-time: penggunaan CPU/memori, uptime, trafik bandwidth per interface, dan jumlah user hotspot aktif — semua dalam satu halaman.

## Fitur

- Kelola banyak router MikroTik (tambah / edit / hapus) lewat dashboard, tanpa perlu edit config file.
- Polling otomatis ke tiap router secara berkala (interval bisa diatur) melalui RouterOS API.
- Kartu status per router: online/offline, CPU load, pemakaian memori, uptime, identity.
- Grafik mini (sparkline) trafik download/upload beberapa sample terakhir.
- Tabel rincian per interface (status up/down, rx/tx rate).
- Opsi memantau jumlah user hotspot aktif per router.
- Tombol "Test" untuk memaksa polling ulang satu router secara instan (misalnya setelah ganti kredensial).
- Login sederhana (single admin user) untuk melindungi dashboard, karena berisi kredensial router.

## Arsitektur singkat

- **Backend**: Node.js + Express. Terhubung ke tiap router lewat RouterOS API (paket `node-routeros`, koneksi TCP langsung ke port API MikroTik — bukan lewat SSH/Winbox).
- **Penyimpanan**: file JSON lokal (`data/routers.json`), tidak butuh database eksternal. Cocok untuk instalasi skala kecil-menengah (puluhan router).
- **Polling**: proses background di server menarik data semua router setiap `POLL_INTERVAL_MS`, hasilnya disimpan di cache memori dan disajikan ke frontend lewat REST API.
- **Frontend**: HTML + JavaScript polos (tanpa framework/build step), memanggil REST API dan me-render ulang setiap beberapa detik.

## Instalasi

Prasyarat: Node.js 18+.

```bash
npm install
cp .env.example .env
```

Edit `.env` sesuai kebutuhan:

| Variabel | Keterangan |
|---|---|
| `PORT` | Port web server (default `3000`) |
| `ADMIN_USER` / `ADMIN_PASSWORD` | Kredensial login dashboard — **wajib diganti** dari nilai default |
| `SESSION_SECRET` | String acak untuk menandatangani cookie sesi — **wajib diganti** dengan nilai unik & panjang |
| `POLL_INTERVAL_MS` | Jeda antar polling ke semua router, dalam milidetik (default `10000`) |
| `MIKROTIK_TIMEOUT_SEC` | Timeout koneksi ke tiap router MikroTik, dalam detik (default `5`) |

Jalankan:

```bash
npm start
```

Buka `http://localhost:3000`, login dengan `ADMIN_USER`/`ADMIN_PASSWORD` dari `.env`, lalu tambahkan router pertama lewat tombol **+ Tambah Router**.

### Menambahkan router

Setiap router MikroTik harus mengaktifkan **API service** (`IP > Services > api`, default port `8728`; atau `api-ssl` di port `8729` bila menggunakan TLS). Isi form dengan:

- **Nama** — label bebas untuk router ini di dashboard.
- **Host/IP** — alamat IP/hostname router yang bisa dijangkau server multi-mikmon.
- **Port API** — kosongkan untuk pakai default (`8728`, atau `8729` jika TLS dicentang).
- **Username/Password** — kredensial user MikroTik. Disarankan membuat user API terpisah dengan hak akses `read` saja (grup `read`), bukan akun `admin` utama.

## Struktur proyek

```
src/
  server.js       entry point Express + wiring middleware/route
  config.js       load & validasi environment variable
  auth.js         cek kredensial login & middleware requireAuth
  store.js        CRUD konfigurasi router (file JSON)
  mikrotik.js      koneksi RouterOS API & ambil snapshot data satu router
  poller.js        loop polling berkala + cache hasil + hitung rate bandwidth
  routes/
    auth.js        POST /api/auth/login, /logout, GET /api/auth/session
    routers.js      CRUD router: GET/POST/PUT/DELETE /api/routers, POST /api/routers/:id/test
    stats.js        GET /api/stats (cache semua router), GET /api/stats/:id
public/
  index.html, css/, js/app.js   frontend dashboard (vanilla JS)
data/
  routers.json     konfigurasi router tersimpan (auto-dibuat, di-gitignore)
```

## Keamanan & keterbatasan

- Kredensial router disimpan **plain text** di `data/routers.json` (bukan terenkripsi). Batasi akses ke server & folder `data/`, dan pertimbangkan menjalankan aplikasi ini hanya di jaringan internal/VPN.
- Login dashboard menggunakan satu akun admin dari environment variable, tanpa manajemen multi-user/role. Cukup untuk pemakaian tim kecil; untuk kebutuhan multi-user sebaiknya ditambah lapisan auth terpisah (mis. reverse proxy dengan SSO).
- Data cache polling disimpan di memori proses (bukan database), sehingga riwayat grafik hilang saat server di-restart — sesuai desain untuk dashboard real-time, bukan alat pelaporan historis jangka panjang.
- Paket `node-routeros` yang dipakai untuk komunikasi API sudah berstatus discontinued oleh maintainer aslinya (tidak menerima update baru), namun API RouterOS classic yang digunakan bersifat stabil.
