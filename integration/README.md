# Bolang · Orkestrasi Rencana (layanan integrasi, TST)

| | |
|---|---|
| URL layanan | `https://bertigasamatitut-int.stei.fun/api` |
| Dokumentasi | `https://bertigasamatitut-int.stei.fun/api/docs` |
| Tempat jalan | VM Proxmox (container `backupmuti`), bukan STB |

Dokumen ini membahas folder `integration/`. Gambaran proyek secara utuh ada di [README utama](../README.md), dan layanan inti yang dipanggilnya ada di [backend/README.md](../backend/README.md).

Layanan integrasi Tugas 3. Menggabungkan **Bolang API** (core di STB) dengan API kelompok lain. Sesuai arsitektur
target, layanan ini **tidak dijalankan di STB**: STB hanya untuk microservice core supaya tidak hang. Layanan ini
jalan di VM (Proxmox, container backupmuti) atau laptop.

```
Aplikasi mobile ──► Orkestrasi Rencana (VM) ──► Bolang API (STB)
                        ├──► Kisah & Kalender Budaya  ciciclaypot.stei.fun
                        └──► Bandung Xplore           bebas.stei.site
Aplikasi mobile ──► Bolang API (STB) ──► OSRM, Open-Meteo     (rute & cuaca untuk penyusun jadwal)
```

Layanan ini tidak punya database. Katalog Tempat diambil dari Bolang API (`GET /places`, cache 10 menit).
Panggilan ke kelompok lain memakai timeout 8 detik dan di-cache 10 menit; kalau sebuah layanan gagal, layanan itu tidak dicoba lagi selama 60 detik dan
endpoint-nya menjawab `503 UPSTREAM_ERROR`, jadi aplikasi cukup menyembunyikan bagian itu.

## Endpoint

Semua endpoint bisa dipanggil dengan atau tanpa awalan `/api`. Dokumentasi Swagger: `/api/docs`.

| Endpoint | Sumber | Keterangan |
|---|---|---|
| `GET /health` | | Status layanan |
| `GET /context/stories?region_codes=&place_id=` | Kisah & Kalender Budaya | Kisah per wilayah; kisah dalam 1,5 km dari `place_id` paling atas |
| `GET /context/events?from&to&region_code&place_id` | Kisah & Kalender Budaya | Acara budaya, bawaan hari ini sampai 3 hari ke depan |
| `GET /context/food?lat&lon&radius_m&limit` | Bandung Xplore | Kuliner di sekitar titik |
| `POST /itineraries/{id}/meals` | Bandung Xplore → Bolang API | Body `{xplore_id, date?, after_place_id?, visit_min?}` + `Authorization: Bearer <JWT Bolang>`. Data tempat makan diambil dari Xplore lalu diteruskan ke Bolang API |

Galat: `{"error": "KODE", "message": "..."}`. Batas 60 permintaan/menit per IP.

## Menjalankan di VM (backupmuti)

```bash
cd ~/bolang-tst-pawm && git pull
cd integration
cp .env.example .env && nano .env      # isi INTEGRATION_TUNNEL_TOKEN (token tunnel BARU, bukan token STB)
sudo docker compose up -d --build
curl http://localhost:8100/health
sudo docker compose --profile tunnel up -d     # buka ke internet
```

Tunnel layanan ini **terpisah** dari tunnel STB: buat tunnel baru di Cloudflare Zero Trust, Service URL
`http://integration:8000`, dengan hostname sendiri. Tunnel cadangan core (`backend/`, profile `tunnel`) tetap
mati kecuali STB sedang mati.

Setelah hostname-nya aktif, isi di `mobile/.env`:

```
EXPO_PUBLIC_ORCHESTRATOR_URL=https://bertigasamatitut-int.stei.fun/api
```

Alamat ini juga sudah tertanam di profil build APK (`mobile/eas.json`).

## Tes

```bash
pip install -r requirements-dev.txt
python -m pytest -v      # 8 tes: respons mitra ditiru, termasuk mitra mati dan penerusan JWT
```
