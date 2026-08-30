# multi-mikmon

Panel manajemen multi-tenant untuk banyak router MikroTik: monitoring, pelanggan PPPoE,
voucher hotspot, dan billing. Backend REST API dengan Node.js + Express + PostgreSQL.

Status: **v0.1 — backend scaffold.** Belum ada UI; semua diakses lewat REST API.

## Fitur

- **Multi-router** — kredensial tiap router disimpan terenkripsi (AES-256-GCM), koneksi RouterOS API di-pool dan dipakai ulang.
- **Multi-tenant + role** — `superadmin`, `admin`, `operator`, `viewer`. Semua data pelanggan/voucher/tagihan ter-scope per tenant.
- **Monitoring** — poller cron mengambil CPU, memori, uptime, jumlah sesi aktif tiap menit dan menyimpannya sebagai time series.
- **PPPoE** — CRUD pelanggan yang otomatis push ke `/ppp/secret`, suspend/aktifkan, putus sesi aktif, dan import pelanggan dari router yang sudah jalan.
- **Voucher hotspot** — generate batch kode unik, push ke `/ip/hotspot/user` sekali koneksi, export CSV untuk dicetak, sinkronisasi status terpakai.
- **Billing** — generate tagihan bulanan (idempoten), catat pembayaran, isolir otomatis pelanggan yang menunggak, buka isolir saat lunas.

## Persyaratan

- Node.js 20+
- PostgreSQL 14+
- Router MikroTik dengan service `api` aktif (`/ip service enable api`), port 8728 (atau 8729 untuk `api-ssl`)

## Setup

```bash
git clone https://github.com/1S3M4U/multi-mikmon.git
cd multi-mikmon
npm install

cp .env.example .env
npm run keygen          # salin hasilnya ke APP_KEY di .env
# isi juga JWT_SECRET dan DATABASE_URL

npm run migrate
npm run seed
npm run dev
```

Atau dengan Docker:

```bash
cp .env.example .env    # isi APP_KEY & JWT_SECRET
docker compose up -d
docker compose exec app npm run migrate && docker compose exec app npm run seed
```

Akun bawaan seed — **ganti passwordnya begitu login pertama**:

| Email | Password | Role |
|---|---|---|
| `super@mikmon.local` | `ChangeMe123!` | superadmin |
| `admin@demo.local` | `ChangeMe123!` | admin (tenant Demo ISP) |

## Autentikasi

Login mengembalikan JWT; kirim di setiap request sebagai `Authorization: Bearer <token>`.
Superadmin tidak terikat satu tenant, jadi harus menyertakan header `X-Tenant-Id: <uuid>`
saat mengakses endpoint yang ter-scope tenant.

```bash
curl -X POST localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@demo.local","password":"ChangeMe123!"}'
```

## Endpoint

| Method | Path | Keterangan |
|---|---|---|
| POST | `/api/auth/login` | Login, dapat token |
| GET | `/api/auth/me` | Profil + tenant aktif |
| POST | `/api/auth/change-password` | Ganti password sendiri |
| GET/POST/PATCH | `/api/admin/tenants` | Kelola tenant (superadmin) |
| GET/POST/PATCH/DELETE | `/api/admin/users` | Kelola user dalam tenant |
| GET/POST/PATCH/DELETE | `/api/routers` | CRUD router |
| POST | `/api/routers/:id/test` | Tes koneksi + refresh identity |
| GET | `/api/routers/:id/profiles` | Daftar profile PPP & hotspot dari router |
| GET | `/api/monitoring/overview` | Ringkasan dashboard |
| GET | `/api/monitoring/routers/:id/live` | Snapshot realtime |
| GET | `/api/monitoring/routers/:id/metrics?hours=24` | Time series historis |
| GET/POST/PATCH/DELETE | `/api/pppoe` | CRUD pelanggan PPPoE |
| POST | `/api/pppoe/:id/status` | Suspend / aktifkan |
| GET | `/api/pppoe/active/:routerId` | Sesi PPPoE aktif |
| POST | `/api/pppoe/active/:routerId/disconnect` | Putus sesi |
| POST | `/api/pppoe/import/:routerId` | Import secret dari router |
| GET/POST | `/api/hotspot/batches` | Batch voucher |
| GET | `/api/hotspot/batches/:id/export?format=csv` | Export untuk dicetak |
| POST | `/api/hotspot/sync/:routerId` | Sinkron status voucher terpakai |
| GET | `/api/hotspot/active/:routerId` | Sesi hotspot aktif |
| GET | `/api/billing/invoices` | Daftar tagihan (`?status=`, `?overdue=true`) |
| POST | `/api/billing/invoices/generate` | Generate tagihan bulanan |
| POST | `/api/billing/invoices/:id/pay` | Catat pembayaran |
| POST | `/api/billing/isolir` | Isolir semua penunggak |
| GET | `/api/billing/summary?months=6` | Rekap pendapatan |

## Struktur

```
src/
├── config/       konfigurasi terpusat + validasi env
├── db/           koneksi knex, migrasi, seed
├── middleware/   auth JWT, role, scoping tenant, error handler
├── mikrotik/     connection pool + wrapper perintah RouterOS
├── modules/      auth, tenants, routers, monitoring, pppoe, hotspot, billing
├── jobs/         poller monitoring, generate tagihan, prune metrik
└── utils/        enkripsi, logger, helper HTTP, audit log
```

## Catatan operasional

- **APP_KEY tidak boleh berubah** setelah ada router/pelanggan tersimpan — password lama tidak akan bisa didekripsi lagi.
- Jalankan satu instance saja dengan `ENABLE_JOBS=true`. Kalau di-scale horizontal, instance lain harus `ENABLE_JOBS=false` supaya poller tidak dobel.
- Untuk produksi, taruh di belakang nginx/Caddy dengan TLS dan batasi akses port API MikroTik hanya dari IP server ini.

## Rencana berikutnya

- [ ] Dashboard web (React/Vue) di atas API ini
- [ ] Template cetak voucher (PDF/thermal)
- [ ] Notifikasi tagihan via WhatsApp/Telegram
- [ ] Payment gateway (Midtrans/Xendit) + auto-reactivate
- [ ] Grafik trafik per interface realtime (WebSocket)
- [ ] Test suite + CI
