# Bolang

**Bolang, liburan tanpa jadwal bolong.**

Bolang (bocah petualang) adalah aplikasi perencana jalan-jalan beberapa hari di Bandung Raya. Pengguna memilih tempat, tanggal, titik awal, dan kendaraan, lalu Bolang menyusun urutan kunjungan per hari beserta jam tiba, waktu tempuh, jam buka, prakiraan cuaca, dan tempat makan. Kalau peluang hujan tinggi di tempat ruang terbuka, Bolang menawarkan pengganti di ruang tertutup.

| | |
|---|---|
| Kelas | II3160 TST × II3140 PWAM, K01 (kelompok Bertiga Sama Titut) |
| Tim | Muthia Ariesta Anggraeni (18224045, Backend & Bisnis, TST) · Benedicta Sherin Chyntia Putri (18224065, Mobile, PWAM) |
| Layanan inti | `https://bertigasamatitut.stei.fun/api` · cek: `GET /api/health` |
| Layanan integrasi | `https://bertigasamatitut-int.stei.fun/api` |
| Dokumentasi API | `https://bertigasamatitut.stei.fun/api/docs` · Swagger `/api/swagger` · OpenAPI `/api/openapi.json` (salinan di [`docs/openapi.json`](docs/openapi.json)) |
| Aplikasi | Android, versi 1.1.0 (versionCode 2), package `id.ac.itb.s18224065.bolang` |
| Desain | [Figma TSTxPAWM](https://www.figma.com/design/SylhCAFnEDlnvJbvZssuuE/TSTxPAWM), section *04 · Screens — Final (kode v1.1.0)* |
| Akun demo | `demo@bolang.id` / `bolang2026` (peran user) |

## 1. Fitur

**Wisatawan**
- Jelajahi Katalog Tempat (55 tempat) dan kuliner dari Bandung Xplore, dengan pencarian, filter ruang terbuka/tertutup, dan kategori.
- Detail Tempat: jam buka seminggu, cuaca 7 hari, kisah budaya dan acara di sekitar (dari Kisah & Kalender Budaya), kuliner terdekat, dan peta.
- Buat itinerary beberapa hari dari titik awal, tanggal, durasi, batas jam per hari, dan kendaraan (mobil, motor, jalan kaki). Tempat yang tidak muat masuk daftar *tidak terjadwal* beserta alasannya.
- Detail Rencana: timeline per hari, cuaca, peta rute, peringatan `RAIN_RISK` dengan usulan pengganti, ubah urutan dengan seret, kunci stop, tambah tempat makan, tandai selesai.
- Bagikan rencana yang sudah selesai sebagai template, atau pakai template orang lain.
- Pesan jasa agen (pemandu atau transportasi) dengan perkiraan biaya dari jam perjalanan tiap hari.

**Agen** (akun wisatawan yang pengajuannya disetujui)
- Pindah ke mode Agen, menerima atau menolak pesanan, melihat rencana dan kontak wisatawan, mencatat harga dan pembayaran.

**Admin**
- Menambah, mengubah, dan menghapus tempat, meninjau pengajuan agen, memoderasi agen dan template, serta membuat API key untuk kelompok lain.

## 2. Arsitektur

![Arsitektur Bolang](docs/arsitektur.png)

```
 Aplikasi mobile (Expo, APK)
   │
   ├── HTTPS ──► Cloudflare Tunnel ──► STB HG680P (Armbian arm64)
   │                                   ├─ gateway      nginx:1.28-alpine  rate limit, CORS, batas body
   │                                   └─ core-service FastAPI + SQLite   Katalog Tempat, penyusun jadwal,
   │                                        │                             auth, template, agen
   │                                        ├──► OSRM        (rute)
   │                                        └──► Open-Meteo  (cuaca)
   │
   ├── HTTPS ──► Cloudflare Tunnel ──► VM Proxmox
   │                                   └─ Orkestrasi Rencana (FastAPI, tanpa database)
   │                                        ├──► Bolang API (layanan inti di atas)
   │                                        ├──► Kisah & Kalender Budaya  (kisah, acara)
   │                                        └──► Bandung Xplore           (kuliner)
   │
   ├── HTTPS ──► Bandung Xplore GET /places/{id}  (detail kuliner, publik tanpa key)
   └── HTTPS ──► OpenStreetMap  (tile peta, garis rute, pencarian alamat)
```

Pembagian tanggung jawabnya:

- **Layanan inti** di STB memegang data milik Bolang dan aturan penjadwalan. Layanan ini tidak pernah memanggil layanan kelompok lain, supaya STB tetap ringan dan tidak ikut lambat kalau layanan lain bermasalah.
- **Orkestrasi Rencana** di VM adalah *Anti-Corruption Layer*: data kelompok lain diterjemahkan ke bentuk Bolang di sini. Panggilan keluar memakai timeout 8 detik, cache 10 menit, dan jeda 60 detik setelah gagal. Kalau satu mitra mati, aplikasi cukup menyembunyikan bagian itu.
- **Aplikasi** memanggil semua server lewat satu `ApiService`. Token login disimpan di SecureStore, dan API key mitra tidak pernah masuk APK.

## 3. Isi repositori

| Folder | Isi | Teknologi | Jalan di | Mata kuliah |
|---|---|---|---|---|
| [`backend/`](backend/README.md) | Layanan inti: Katalog Tempat, itinerary, template, agen, pesanan, auth | Python 3.12, FastAPI, SQLite, Docker Compose, Nginx | STB HG680P | TST |
| [`integration/`](integration/README.md) | Orkestrasi Rencana: kisah, acara, dan kuliner dari kelompok lain, serta stop makan | Python 3.12, FastAPI, httpx | VM Proxmox | TST |
| [`mobile/`](mobile/README.md) | Aplikasi Android, 22 layar | React Native, Expo SDK 58, React Navigation 7 | HP (Expo Go / APK) | PWAM |
| [`docs/`](docs/) | Diagram arsitektur dan kontrak OpenAPI | | | Keduanya |

Detail endpoint, aturan penjadwalan, contoh request, dan daftar layar ada di README tiap folder. Ringkasan pentingnya ada di bawah.

## 4. Layanan inti (ringkas)

| Kelompok endpoint | Contoh | Auth |
|---|---|---|
| Katalog Tempat | `GET /places?limit=100`, `GET /places/{id}`, `GET /places/{id}/photo` | Publik / X-API-Key |
| Akun | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` | Publik / JWT |
| Itinerary | `POST /itineraries`, `GET`/`PATCH`/`DELETE /itineraries/{id}`, `POST /itineraries/{id}/meals`, `POST /itineraries/{id}/share` | JWT pemilik |
| Template | `GET /templates?q&place_id&days` | Publik |
| Agen dan pesanan | `GET /itineraries/{id}/agents`, `POST /bookings`, `GET`/`PATCH /agent/bookings/{id}` | JWT |
| Rute dan cuaca | `POST /route/estimate`, `GET /weather` | Publik |
| Admin | `/admin/agents`, `/admin/agent-applications`, `/admin/api-keys`, `POST`/`PATCH`/`DELETE /places` | JWT admin |

Aturan penjadwalan utama: urutan dari tempat terdekat dengan titik awal (stop yang dikunci tidak dipindah), kunjungan harus di dalam jam buka, satu hari maksimal 10 jam secara bawaan, dan peluang hujan 70% atau lebih di tempat ruang terbuka memicu `RAIN_RISK` dengan usulan tempat ruang tertutup dalam 10 km. Waktu tempuh dari OSRM dikali faktor kemacetan (mobil × 1,5, motor × 1,2); kalau OSRM tidak terjangkau, dipakai perkiraan garis lurus.

Format galat seragam: `{"error": "KODE", "message": "..."}`. Batas 60 permintaan per menit per IP atau per API key.

## 5. Integrasi antarkelompok

| Arah | Kelompok | Endpoint | Untuk |
|---|---|---|---|
| Bolang memakai | Kisah & Kalender Budaya (`ciciclaypot.stei.fun`) | `GET /stories`, `GET /events?from&to` | Kisah di Detail Tempat (radius 1,5 km), acara budaya hari ini sampai 3 hari ke depan |
| Bolang memakai | Bandung Xplore (`bebas.stei.site`) | `GET /places?category=kuliner`, `GET /places/{id}` | Kuliner terdekat, Detail Kuliner, dan stop makan di itinerary |
| Memakai Bolang | Kisah & Kalender Budaya | `GET /api/places?limit=100` | Tempat wisata di sekitar kisah atau acara |
| Memakai Bolang | Bandung Xplore | `GET /api/places`, `GET /api/places/{id}` | Data tempat wisata Bandung Raya |
| Memakai Bolang | Matcha Baobei | `GET /api/places`, `GET /api/places/{id}` | Data tempat wisata Bandung Raya |

Field Katalog Tempat yang dijamin untuk pemakai: `id`, `name`, `lat`, `lon`, `region_code`, `category`, `opening_hours`, `default_visit_min`, `outdoor`. Kesepakatan lengkap ada di [backend/README.md bagian 5](backend/README.md#5-integrasi-dengan-layanan-lain).

## 6. Deployment

| Komponen | Lokasi | Cara jalan | Akses publik |
|---|---|---|---|
| core-service + gateway | STB HG680P, Armbian arm64, RAM 2 GB | `docker compose up -d --build` di `backend/` | Cloudflare Tunnel (service systemd) → `bertigasamatitut.stei.fun/api` |
| Orkestrasi Rencana | VM Proxmox | `docker compose up -d --build` di `integration/` | Cloudflare Tunnel terpisah → `bertigasamatitut-int.stei.fun/api` |
| Aplikasi | HP Android | EAS Build profil `preview` → APK | – |

Batas sumber daya di STB: core-service 256 MB dan 0,5 CPU, gateway 64 MB dan 0,25 CPU. Saat diukur dengan `docker stats --no-stream`, core-service memakai sekitar 67 MiB dan gateway sekitar 12 MiB. Rahasia (JWT secret, kredensial admin, token tunnel, API key mitra) disimpan di `.env` yang tidak masuk Git. Basis data dicadangkan harian dengan `backend/scripts/backup-db.sh`.

## 7. Menjalankan secara lokal

```bash
# Layanan inti (butuh Docker)
cd backend
cp .env.example .env              # isi JWT_SECRET, ADMIN_*, DEMO_PASSWORD
docker compose up -d --build
curl localhost/api/health

# Layanan integrasi
cd ../integration
cp .env.example .env
docker compose up -d --build
curl localhost:8100/health

# Aplikasi (butuh Node.js LTS dan Expo Go SDK 58)
cd ../mobile
npm install
cp .env.example .env              # URL layanan sudah terisi; EXPO_PUBLIC_USE_DUMMY=true untuk demo tanpa server
npx expo start -c
```

## 8. Pengujian

| Bagian | Perintah | Jumlah tes |
|---|---|---|
| Layanan inti | `cd backend && pip install -r requirements-dev.txt && python -m pytest -v` | 30 |
| Layanan integrasi | `cd integration && pip install -r requirements-dev.txt && python -m pytest -v` | 8 |
| Aplikasi | `cd mobile && npm run test:ci` | 254 (38 berkas) |

Tes layanan inti memakai SQLite sementara dan OSRM/Open-Meteo tiruan. Tes integrasi meniru respons mitra, termasuk mitra yang mati. Tes aplikasi mencakup fungsi utilitas, ApiService dengan fetch tiruan, context, komponen, dan layar utama.
