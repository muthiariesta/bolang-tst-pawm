# Bolang · Backend (TST)

Microservice di balik aplikasi Bolang: Penyusun itinerary wisata N hari di Bandung Raya. Layanan ini memperhitungkan jarak, waktu tempuh, jam buka, dan cuaca, dengan Katalog Tempat milik sendiri.

| | |
|---|---|
| Kelas | II3160 TST × II3140 PWAM, K01 |
| Tim | Muthia Ariesta Anggraeni (18224045, Backend TST) · Benedicta Sherin Chyntia Putri (18224065, Mobile PWAM) |
| URL layanan | `https://bertigasamatitut.stei.fun/api` |
| Dokumentasi | `https://bertigasamatitut.stei.fun/api/docs` (panduan lengkap) · `/api/swagger` (coba langsung) · kontrak: `/api/openapi.json`, salinan di `docs/openapi.json` (root repo) |
| Cek hidup | `GET https://bertigasamatitut.stei.fun/api/health` |
| Versi | 1.4.0 |

Dokumen ini membahas microservice di folder `backend/` yang berjalan di STB. Gambaran proyek secara utuh ada di [README utama](../README.md), aplikasi mobile ada di [mobile/README.md](../mobile/README.md).

## 1. Arsitektur

![Arsitektur Bolang](../docs/arsitektur.png)

STB HG680P (Armbian, arm64, RAM 2 GB, terbaca 1,87 GB) hanya menjalankan container microservice. Semua trafik publik masuk lewat Cloudflare Tunnel, jadi tidak ada port yang dibuka ke internet.

| Container | Image | Batas | Fungsi |
|---|---|---|---|
| gateway | `nginx:1.28-alpine`, port 80 | 64m, 0.25 CPU | Titik masuk tunggal, rate limit 60/menit per IP (pakai `CF-Connecting-IP`), CORS, batas body 64 KB |
| core-service | FastAPI (Python 3.12), arm64 | 256m, 0.5 CPU | Katalog Tempat, penjadwalan itinerary, template, adapter OSRM & Open-Meteo dengan cache, auth JWT dan X-API-Key |
| tunnel | `cloudflared` sebagai service systemd di STB | 64 MB (opsional lewat systemd) | Akses publik ke `https://bertigasamatitut.stei.fun`. Rute `/api/*` diarahkan ke `http://gateway:80` |
| database | SQLite di volume `jr-data` | ikut core | Tidak ada port database yang terbuka |

Semua container memakai `restart: unless-stopped` dan rotasi log `max-size: 10m, max-file: 3`. Rahasia disimpan di `.env` yang tidak di-commit.

Layanan inti tidak memanggil layanan tim lain. Data dari luar hanya OSRM (rute) dan Open-Meteo (cuaca). Keduanya memakai timeout 5 detik, retry 1 kali, lalu cache atau fallback. Kisah dan acara dari Kisah & Kalender Budaya serta kuliner dari Bandung Xplore digabungkan oleh Orkestrasi Rencana di luar STB (folder [`integration/`](../integration/README.md), dijalankan di VM Proxmox, `https://bertigasamatitut-int.stei.fun/api`).

## 2. Daftar endpoint

Base URL: `https://bertigasamatitut.stei.fun/api`. Lewat tunnel, hanya path berawalan `/api` yang diarahkan ke layanan ini. Path lain di domain yang sama mengarah ke aaPanel STB.

| Method & path | Auth | Fungsi |
|---|---|---|
| `GET /health` | Publik | Pemeriksaan kesehatan layanan |
| `POST /auth/register` | Publik | Daftar akun (peran `user`) |
| `POST /auth/login` | Publik | Masuk, menghasilkan JWT berumur 1 jam |
| `GET /auth/me` | JWT | Profil pemilik token |
| `GET /places?category&region_code&outdoor&page&limit` | Publik | Daftar Katalog Tempat, maksimal `limit=100` per halaman. `region_code` cocok per awalan (`32.73` = semua kecamatan Kota Bandung). **Dipakai kelompok lain** (bagian 5) |
| `GET /places/{id}` | Publik | Detail tempat: koordinat, kode kecamatan, jam buka, lama kunjungan bawaan, deskripsi, foto |
| `GET /places/{id}/photo` | Publik | File foto tempat (diunduh sekali dari Wikimedia Commons lalu disimpan di server) |
| `POST /places` · `PATCH /places/{id}` · `DELETE /places/{id}` | JWT admin | Tambah, ubah, hapus tempat |
| `POST /itineraries` | JWT | Buat itinerary dari `place_ids`, titik awal, tanggal mulai, jumlah hari, mode perjalanan (`mobil`, `motor`, `walking`) |
| `GET /itineraries` | JWT | Daftar itinerary milik sendiri |
| `GET /itineraries/{id}` · `DELETE /itineraries/{id}` | JWT pemilik | Detail per hari (stop, waktu tiba, rute, cuaca, peringatan, daftar tidak terjadwal), atau hapus |
| `PATCH /itineraries/{id}` | JWT pemilik | Ubah urutan (`order`), kunci stop (`locked`), status (`draft`/`selesai`), agen (`agent_id`) |
| `POST /itineraries/{id}/places` | JWT pemilik | Tambah tempat dari katalog ke itinerary |
| `POST /itineraries/{id}/meals` | JWT pemilik | Tambah tempat makan (dipanggil layanan integrasi, data dari Bandung Xplore) |
| `POST /itineraries/{id}/share` | JWT pemilik | Bagikan itinerary berstatus `selesai` sebagai template tanpa data pribadi |
| `GET /templates?q&place_id&days` | Publik | Daftar template. `q` mencari nama tempat yang dilewati atau judul |
| `GET /agents?service` · `GET /agents/{id}` | Publik | Agen pemandu dan transportasi mitra (tanpa nomor WhatsApp). Tarif per jam (`price_guide_per_hour`, `price_transport_per_hour`) dan `min_hours` per hari. Agen melayani semua rencana |
| `GET /itineraries/{id}/agents?service` | JWT pemilik | Semua agen beserta perkiraan biaya untuk itinerary itu: jam tiap hari (dari `day_start` sampai selesai di tempat terakhir, minimal `min_hours`) x tarif per jam |
| `POST /bookings` · `GET /bookings?itinerary_id` · `PATCH /bookings/{id}` | JWT | Pesan jasa agen (status `menunggu`), lihat status pesanan sendiri, atau batalkan. Nomor WhatsApp agen tampil setelah pesanan diterima |
| `GET /agent/bookings?status` · `PATCH /agent/bookings/{id}` | JWT agen | Pesanan masuk untuk agen milik akun ini (`menunggu`, `diterima`, `riwayat`); `terima`, `tolak` (wajib alasan), atau `selesai`. Nomor WhatsApp wisatawan tampil setelah diterima |
| `PATCH /agent/bookings/{id}/payment` | JWT agen | Catat pembayaran yang terjadi di luar aplikasi: `final_price` (harga disepakati), `payment_status` (`belum`, `dp`, `lunas`), `paid_amount`, `note`. Wisatawan melihatnya di `GET /bookings` |
| `POST /agent-applications` · `GET /agent-applications/me` | JWT | Ajukan diri menjadi agen dengan akun yang sama, lalu lihat statusnya (`ditinjau`, `disetujui`, `ditolak`) |
| `POST /agents/{id}/contact` | Publik / JWT | Link WhatsApp berisi pesan siap kirim |
| `POST /route/estimate` | Publik | Jarak & waktu tempuh antar dua titik (OSRM × faktor kemacetan, atau perkiraan garis lurus) |
| `GET /weather?lat&lon&date&end_date` | Publik | Prakiraan cuaca harian, hari ini sampai 15 hari ke depan (WIB). Dengan `end_date` hasilnya `{"days":[...]}` |
| `GET/PATCH/DELETE /admin/agents` · `PATCH/DELETE /admin/templates/{id}` | JWT admin | Moderasi agen dan template. Admin tidak menambah agen (agen hanya dari pengajuan yang disetujui) dan tidak membuat template (template hanya dari itinerary pengguna). Agen yang masih punya pesanan aktif tidak bisa dihapus |
| `GET /admin/agent-applications?status` · `PATCH /admin/agent-applications/{id}` | JWT admin | Tinjau pengajuan agen: `setujui` membuat data agen yang tertaut ke akun pemohon, `tolak` wajib alasan |
| `POST /admin/api-keys` · `GET /admin/api-keys` · `DELETE /admin/api-keys/{id}` | JWT admin | Buat, lihat, dan cabut X-API-Key |

Format galat: `{"error":"KODE_ERROR","message":"..."}`. Format daftar: `{"data":[...],"page":1,"total":42}`.

| Status | Kode |
|---|---|
| 400 | `EMAIL_TAKEN`, `PLACE_EXISTS`, `NOT_FINISHED`, `BOOKING_EXISTS`, `INVALID_STATUS`, `ALREADY_AGENT`, `APPLICATION_PENDING` |
| 401 | `UNAUTHORIZED`, `TOKEN_EXPIRED`, `INVALID_CREDENTIALS`, `INVALID_API_KEY` |
| 403 | `FORBIDDEN` (bukan admin, bukan pemilik itinerary, atau pesanan agen lain), `NOT_AGENT` |
| 404 | `NOT_FOUND`, `PLACE_NOT_FOUND` |
| 409 | `AGENT_HAS_ACTIVE_BOOKINGS` (agen masih punya pesanan menunggu atau diterima) |
| 422 | `VALIDATION_ERROR`, `INVALID_ORDER`, `DATE_OUT_OF_RANGE` |
| 429 | `RATE_LIMITED` |
| 503 | `UPSTREAM_UNAVAILABLE` (cuaca sedang tidak tersedia) |

## 3. Cara mendapat akses

| Siapa | Cara | Batas |
|---|---|---|
| Siapa pun (baca katalog, cuaca, rute, template) | Tanpa auth | 60 permintaan/menit per IP |
| Pengguna aplikasi | `Authorization: Bearer <JWT>` dari `POST /api/auth/login` | 60/menit per IP |
| Admin tim | JWT akun berperan `admin` (dibuat dari `ADMIN_EMAIL` di `.env`) | sama |
| Layanan kelompok lain (server ke server) | Header `X-API-Key: jr_...` | 60/menit per key |

Autentikasi dan otorisasi:

- **Password** di-hash dengan bcrypt. **JWT** HS256 berumur 1 jam, berisi `sub` (id pengguna) dan `role`.
- **Peran:** `user` bisa membuat dan mengelola itinerary sendiri. `admin` juga bisa menambah tempat dan mengelola API key.
- **Kepemilikan data:** `GET`, `PATCH`, dan `share` itinerary memeriksa `owner_id`. Pengguna lain mendapat `403 FORBIDDEN`.
- **X-API-Key** dibuat admin lewat `POST /api/admin/api-keys`. Nilainya hanya ditampilkan sekali, disimpan sebagai hash SHA-256, dan bisa dicabut. Setiap pemakaian dicatat di log (`api_client=<nama>`) dan `last_used_at`. Key tidak boleh dimasukkan ke APK.
- Untuk meminta API key, hubungi tim Bolang (Muthia, 18224045) dengan menyebut nama layanan dan endpoint yang dipakai. Key dikirim lewat pesan pribadi.

**Akun demo (peran user):** `demo@bolang.id` / `bolang2026`

## 4. Contoh request

Semua contoh bisa dijalankan dari terminal mana pun (Git Bash, Linux, macOS) atau dicoba langsung di `/api/swagger`.

```bash
BASE=https://bertigasamatitut.stei.fun/api

# 1. Cek layanan
curl $BASE/health
# {"status":"ok","service":"bolang","version":"1.4.0"}
```

### 4.1 Katalog Tempat (endpoint yang dipakai kelompok lain)

```bash
# Semua tempat dalam satu halaman (cara yang dipakai kelompok lain)
curl "$BASE/places?limit=100"

# Dengan API key kelompok (server ke server), kuota 60/menit per key
curl -H "X-API-Key: jr_xxxxxxxx" "$BASE/places?limit=100"

# Filter: tempat ruang tertutup di Kota Bandung
curl "$BASE/places?outdoor=false&region_code=32.73"

# Detail satu tempat
curl $BASE/places/gedung-sate
```

Respons `GET /places/gedung-sate`:

```json
{
  "id": "gedung-sate",
  "name": "Gedung Sate",
  "lat": -6.902477,
  "lon": 107.618782,
  "region_code": "32.73.09",
  "category": "sejarah",
  "opening_hours": {"mon": ["09:30", "16:00"], "tue": ["09:30", "16:00"], "wed": ["09:30", "16:00"],
                    "thu": ["09:30", "16:00"], "fri": ["09:30", "16:00"], "sat": ["09:30", "16:00"], "sun": null},
  "default_visit_min": 60,
  "outdoor": false,
  "updated_at": "2026-12-10T08:20:31+07:00",
  "photo": {"url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/01/Gedung_Sate_Bandung.jpg/1280px-Gedung_Sate_Bandung.jpg",
            "credit": "Gunawan Kartapranata / Wikimedia Commons", "license": "CC BY-SA 3.0",
            "source": "https://commons.wikimedia.org/wiki/File:Gedung_Sate_Bandung.jpg"},
  "description": "Kantor Gubernur Jawa Barat bergaya arsitektur Indo-Eropa dengan ornamen tusuk sate di atapnya."
}
```

Arti field yang sering dipakai: `opening_hours` berisi jam buka per hari (`mon` sampai `sun`), `null` berarti tutup. `region_code` adalah kode wilayah Kemendagri sampai kecamatan. `outdoor` menandai tempat ruang terbuka. Respons daftar berbentuk `{"data":[...],"page":1,"total":55}`.

### 4.2 Akun dan itinerary (JWT)

```bash
# Login akun demo, simpan token
TOKEN=$(curl -s -X POST $BASE/auth/login -H "Content-Type: application/json" \
  -d '{"email":"demo@bolang.id","password":"bolang2026"}' | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")

# Tanpa token ditolak
curl $BASE/itineraries
# {"error":"UNAUTHORIZED","message":"..."}  (401)

# Buat itinerary 2 hari
curl -X POST $BASE/itineraries -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{
  "place_ids": ["tangkuban-parahu","orchid-forest-cikole","curug-dago","museum-geologi","trans-studio-bandung"],
  "start_point": {"lat": -6.9218, "lon": 107.6071},
  "start_date": "2026-12-20", "days": 2, "travel_mode": "mobil"
}'

# Kunci stop lalu hitung ulang, atau tandai selesai
curl -X PATCH $BASE/itineraries/<id> -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"locked": ["museum-geologi"]}'
curl -X PATCH $BASE/itineraries/<id> -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"status": "selesai"}'
```

Potongan respons `POST /itineraries` (hari pertama, saat OSRM tidak terjangkau sehingga `source` = `estimate`; nilai cuaca hanya ilustrasi):

```json
{
  "id": "3f9c1a2b7d4e", "status": "draft", "start_date": "2026-12-20", "days": 2,
  "needs_refresh": false,
  "day_plans": [{
    "date": "2026-12-20",
    "weather": {"date": "2026-12-20", "precipitation_probability": 80, "temp_max": 27.1, "source": "open-meteo"},
    "stops": [{"place_snapshot": {"id": "museum-geologi", "name": "Museum Geologi"},
               "arrival_time": "08:07", "start_time": "09:00", "departure_time": "10:30",
               "wait_min": 53, "visit_min": 90, "locked": false}],
    "legs": [{"from": "start", "to": "museum-geologi", "distance_m": 3679, "duration_s": 441, "source": "estimate"}],
    "warnings": [{"code": "RAIN_RISK", "place_id": "curug-dago",
                  "message": "Peluang hujan 80% di tempat ruang terbuka.",
                  "alternatives": [{"place_id": "museum-geologi", "name": "Museum Geologi", "distance_km": 4.0}]}]
  }],
  "unscheduled": []
}
```

### 4.3 Rute, cuaca, dan agen

```bash
# Estimasi rute (mobil = OSRM x 1,5; motor = OSRM x 1,2; walking = garis lurus)
curl -X POST $BASE/route/estimate -H "Content-Type: application/json" \
  -d '{"from":{"lat":-6.8656,"lon":107.6156},"to":{"lat":-6.9255,"lon":107.6337},"mode":"motor"}'

# Cuaca satu hari, atau rentang beberapa hari
curl "$BASE/weather?lat=-6.9211&lon=107.6094&date=2026-12-20"
curl "$BASE/weather?lat=-6.9211&lon=107.6094&date=2026-12-20&end_date=2026-12-22"

# Agen pemandu dengan tarif per jam termurah, lalu link WhatsApp-nya
curl "$BASE/agents?service=pemandu"
curl -X POST $BASE/agents/<agent_id>/contact -H "Content-Type: application/json" -d '{"people": 4}'

# Perkiraan biaya semua agen untuk satu itinerary, lalu pesan salah satunya
curl "$BASE/itineraries/<id>/agents" -H "Authorization: Bearer $TOKEN"
curl -X POST $BASE/bookings -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"itinerary_id":"<id>","agent_id":"<agent_id>","people":4,"pickup_point":"Stasiun Bandung","pickup_time":"07:30","whatsapp":"0812-3456-7890"}'

# Sisi agen: terima atau tolak pesanan
curl -X PATCH $BASE/agent/bookings/<booking_id> -H "Authorization: Bearer $TOKEN_AGEN" -H "Content-Type: application/json" \
  -d '{"action":"tolak","reason":"Rute di luar jangkauan layanan"}'
```

## 5. Integrasi dengan layanan lain

### 5.1 Kelompok yang memakai API Bolang

Ketiga kelompok di bawah memakai Katalog Tempat Bolang. Mereka memanggilnya langsung sebagai pemakai, sedangkan layanan inti Bolang tidak memanggil balik API mereka.

| Kelompok | Endpoint yang dipakai | Dipakai untuk | Catatan |
|---|---|---|---|
| Kisah & Kalender Budaya (Cici Claypot; Rafi Putra Nugraha 18224079, Illona Nasywa Hannum 18224081) | `GET /api/places?limit=100` | Beranda, Detail Kisah, dan Detail Acara: tempat wisata di sekitar kisah atau acara | Di aplikasi mereka Bolang disebut "Jelajah Rute". Respons diterjemahkan oleh `keTempat()`, dan tempat dicocokkan lewat `region_code`. Cuaca mereka ambil langsung dari Open-Meteo |
| Bandung Xplore (Bebas) | Katalog Tempat (`GET /api/places`) | Data tempat wisata Bandung Raya | Bebas juga penyedia data kuliner untuk Bolang (bagian 5.2) |
| matchabaobei (Salma Az Zahra, Sherry Eunike) | Katalog Tempat (`GET /api/places`) | Data tempat wisata Bandung Raya | |

Kesepakatan untuk pemakai Katalog Tempat:

| Butir | Kesepakatan |
|---|---|
| Path | `GET https://bertigasamatitut.stei.fun/api/places` dan `GET /api/places/{id}` |
| Field yang dijamin ada | `id`, `name`, `lat`, `lon`, `region_code`, `category`, `opening_hours`, `default_visit_min`, `outdoor` |
| Field tambahan | `description`, `photo` (`url`, `credit`, `license`, `source`), `verified`, `updated_at` |
| Halaman | `page` dan `limit` (maksimal 100). Katalog saat ini berisi 55 tempat, jadi `limit=100` cukup satu panggilan |
| Auth | Publik. X-API-Key opsional (minta ke tim Bolang), kuota 60/menit per key |
| Galat | 404 `NOT_FOUND`, 422 parameter tidak valid, 429 terlalu banyak permintaan. Format `{"error":"KODE","message":"..."}` |
| Saran cache | Simpan respons minimal 10 menit; katalog jarang berubah |
| Kredit foto | Foto berlisensi Wikimedia Commons; tampilkan `photo.credit` dan `photo.license` bila foto ditampilkan |

### 5.2 API kelompok lain yang dipakai Bolang

Semua dipanggil oleh layanan integrasi Orkestrasi Rencana di VM (folder [`integration/`](../integration/README.md)), bukan oleh layanan inti di STB.

| Kelompok | Endpoint mereka | Dipakai untuk |
|---|---|---|
| Kisah & Kalender Budaya (`https://ciciclaypot.stei.fun/api`) | `GET /stories`, `GET /events?from&to` | Kisah di Detail Tempat (diurutkan dari yang paling dekat, radius 1,5 km), acara budaya hari ini sampai 3 hari ke depan di Jelajahi |
| Bandung Xplore (`https://bebas.stei.site/api`) | `GET /places?category=kuliner`, `GET /places/{id}` (tanpa key); `GET /public/eat-now` (dengan key) | Kuliner terdekat dan stop makan di itinerary |

Aturan pemakaian: timeout 8 detik, respons di-cache 10 menit, dan setelah gagal layanan itu tidak dipanggil lagi selama 60 detik (endpoint menjawab 503, aplikasi menyembunyikan bagiannya). Galat Kisah & Kalender Budaya berformat `{"detail": "..."}`. Untuk Bandung Xplore, jam buka dibaca dari `open_time`, `close_time`, dan `closed_days`; kalau tidak ada, tempat dianggap buka 00:00 sampai 23:59. Data tempat makan yang sudah masuk itinerary disimpan sebagai salinan, jadi tetap ada walaupun Bandung Xplore mati.

## 6. Aturan penjadwalan

1. Urutan dimulai dari tempat terdekat dengan titik awal (nearest neighbor). Stop yang dikunci tidak dipindahkan saat dihitung ulang.
2. Satu hari maksimal 10 jam secara bawaan (`max_hours`, paling lama 12). Tempat yang tidak muat pindah ke hari berikutnya.
3. Kunjungan harus berada di dalam jam buka. Kalau datang sebelum buka, stop menunggu (`wait_min`). Tempat yang tidak muat di hari mana pun masuk `unscheduled` beserta alasannya (`CLOSED_ON_DAY`, `OUTSIDE_OPENING_HOURS`, `DAY_LIMIT_EXCEEDED`).
4. Peluang hujan 70% atau lebih di hari yang berisi tempat ruang terbuka memicu `RAIN_RISK`, dengan usulan tempat ruang tertutup dalam radius 10 km.
5. Itinerary menyimpan `place_snapshot`. Kalau data tempat berubah, `needs_refresh` bernilai `true`.
6. Waktu tempuh dari OSRM (jalan kosong) dikali faktor kemacetan: mobil × 1,5, motor × 1,2. Kalau OSRM tidak bisa dihubungi dan tidak ada cache, jarak dihitung dari garis lurus × 1,3 (jalan kaki × 1,2) dengan kecepatan rata-rata mobil 22 km/jam, motor 28 km/jam, jalan kaki 4,5 km/jam (`"source":"estimate"`).

## 7. Menjalankan

Di STB (Armbian), dari folder repo:

```bash
cd backend
cp .env.example .env          # isi JWT_SECRET (openssl rand -hex 32), ADMIN_*, DEMO_PASSWORD
docker compose build core-service
docker compose up -d          # gateway di port 80, core-service di jaringan internal
curl localhost/api/health     # {"status":"ok","service":"bolang",...}
docker stats --no-stream      # core-service sekitar 67 MiB dari batas 256 MiB, gateway sekitar 12 MiB dari 64 MiB
```

Cloudflare Tunnel berjalan sebagai service di STB, bukan sebagai container:

```bash
apt-get install -y cloudflared            # dari repo pkg.cloudflare.com
mkdir -p /etc/cloudflared
printf '%s' '<TOKEN_TUNNEL>' > /etc/cloudflared/token && chmod 600 /etc/cloudflared/token
cloudflared service install <TOKEN_TUNNEL>
echo "127.0.0.1 gateway" >> /etc/hosts    # nama gateway di rute tunnel = port 80 STB
systemctl status cloudflared              # active (running)
```

Rute di dashboard Cloudflare:

| Hostname dan path | Service |
|---|---|
| `bertigasamatitut.stei.fun` path `^/api(/.*)?$` | `http://gateway:80` (layanan Bolang) |
| `bertigasamatitut.stei.fun` | `https://localhost:1122` (aaPanel) |

Sebagai alternatif, tunnel bisa dijalankan sebagai container di compose: isi `TUNNEL_TOKEN` di `.env`, lalu `docker compose --profile tunnel up -d`.

Image juga bisa dibangun di laptop untuk arm64, lalu dibawa ke STB:

```bash
docker buildx build --platform linux/arm64 -t bolang-core:1.1 --load backend
docker save bolang-core:1.1 | gzip > core.tar.gz   # salin ke STB, lalu: docker load < core.tar.gz
```

Backup harian SQLite: `sh scripts/backup-db.sh` (dari folder `backend`) (pasang di crontab, menyimpan 7 salinan terakhir).

Tes otomatis (30 tes, memakai SQLite sementara dan layanan luar tiruan):

```bash
pip install -r requirements-dev.txt
python -m pytest -v
```