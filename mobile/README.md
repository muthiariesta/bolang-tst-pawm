# Bolang · Aplikasi Mobile (PWAM)

Aplikasi mobile Bolang untuk microservice **Jelajah Rute** di ekosistem Jelajah Nusantara. Fungsinya menyusun itinerary wisata N hari di Bandung Raya dengan memperhitungkan jarak, waktu tempuh, jam buka, dan cuaca. Dibangun dengan React Native + Expo dan mengikuti struktur materi praktikum II3140 (KatalogKu, Modul 1–10).

| | |
|---|---|
| Kelas | II3160 TST × II3140 PWAM, K01 |
| Tim | Muthia Ariesta Anggraeni (18224045, Backend TST) · Benedicta Sherin Chyntia Putri (18224065, Mobile PWAM) |
| Tech stack | Expo SDK 58 · React Native · React Navigation 7 (native-stack + bottom-tabs) · Context API · Jest + React Native Testing Library |
| Backend | `https://bertigasamatitut.stei.fun/api` (lihat [backend/README.md](../backend/README.md)) |
| Desain | [Figma: TSTxPAWM](https://www.figma.com/design/SylhCAFnEDlnvJbvZssuuE/TSTxPAWM) (halaman HiFi: Design System, Components, 16 layar) |
| Package | `id.ac.itb.s18224065.bolang` |
| Versi | 1.0.0 |

Dokumen ini membahas aplikasi di folder `mobile/`. Gambaran proyek secara utuh ada di [README utama](../README.md), dan microservice yang dipanggil aplikasi ada di [backend/README.md](../backend/README.md).

## 1. Arsitektur

```
 HP (Expo Go / APK)                         Server
┌───────────────────────────┐   HTTPS   ┌──────────────────────────────────────┐
│ screens/  ←  components/  │──────────▶│ Jelajah Rute (STB, Cloudflare Tunnel)│
│     │          theme/     │           │ /places /itineraries /templates      │
│ context/ (Auth, Plan)     │           │ /weather /route/estimate /auth       │
│     │                     │   HTTPS   ├──────────────────────────────────────┤
│ services/ApiService.js ───┼──────────▶│ Orkestrasi Rencana (di luar STB)     │
│     └─ mockApi.js (dummy) │           │ kisah & acara → Kisah & Kalender Budaya│
│                           │           │ kuliner → Xplor Bandung              │
│ services/OsmService.js ───┼──────────▶├──────────────────────────────────────┤
│  (peta, rute, pencarian)  │           │ OpenStreetMap: tile · OSRM · Nominatim│
└───────────────────────────┘           └──────────────────────────────────────┘
```

- Semua panggilan server lewat `src/services/ApiService.js` (backend & orkestrasi) dan `src/services/OsmService.js` (layanan terbuka OpenStreetMap). Tidak ada URL API di file screen.
- Layanan inti tidak pernah memanggil layanan tim lain. Kisah, acara, dan kuliner diambil dari **Orkestrasi Rencana**, dan setiap bagiannya dimuat terpisah. Jika satu layanan mati, hanya bagian itu yang menampilkan pesan "belum tersedia".
- **Mode dummy** (`EXPO_PUBLIC_USE_DUMMY=true`) mengganti server dengan `mockApi.js`. Bentuk respons dan aturan penjadwalannya sama, jadi aplikasi bisa didemokan tanpa STB.

Struktur folder (mengikuti slide "Struktur Folder Akhir"):

```
mobile/
├── App.js                 Provider (SafeArea, Auth, Plan) + font + AppNavigator
├── index.js               registerRootComponent
├── app.json               nama, ikon, splash, package (M2, M9)
├── eas.json               profil build APK + URL API https (M9, M10)
├── .env.example           EXPO_PUBLIC_API_URL, EXPO_PUBLIC_ORCHESTRATOR_URL, EXPO_PUBLIC_USE_DUMMY (+ opsional URL OSM)
├── assets/                ikon, adaptive icon, splash, ilustrasi @1x/@2x/@3x, foto tempat
├── __tests__/             7 file unit test (M8)
└── src/
    ├── theme/             colors, typography, spacing, layout (token Figma)
    ├── components/        54 komponen reusable (M3, M4)
    ├── screens/           15 layar (M4–M7)
    ├── navigation/        AppNavigator (Stack + Tab), routes (M5)
    ├── context/           AuthContext, PlanContext (M6, M7)
    ├── hooks/             useForm, useApi, useResponsive (M6)
    ├── utils/             validators, format, openingHours, itinerary, geo, mapTiles (M6)
    ├── services/          ApiService, errors, storage, mockApi (M7)
    └── data/              categories, constants, dummy, placeImages (M4)
```

## 2. Layar & user story

Setiap frame di Figma menjadi satu file di `src/screens/`. Tab bar (Nav/BottomBar-FAB): **Jelajahi | Rencana | (+) | Template | Profil**; tombol + di tengah membuka Buat Itinerary dan menampilkan jumlah tempat terpilih. Layar lain dibuka di atas tab lewat Stack.

| Figma | Screen | User story | Endpoint |
|---|---|---|---|
| 01 Onboarding | `OnboardingScreen` | – | – |
| 10 Masuk / Daftar | `AuthScreen` | Akun & peran | `POST /auth/login`, `POST /auth/register`, `GET /auth/me` |
| 17 Jelajahi — Kartu Foto | `JelajahiScreen` (tab) | US-01 kartu foto, cari + filter ruang terbuka/dalam ruangan, chip kategori, hati = tambah ke rencana, lonceng pengumuman acara 7 hari, pengumuman acara hari ini, kartu Xplor Bandung di antara kartu | `GET /places`, Orkestrasi: `/context/events`, `/context/food` |
| 18 Detail Tempat — Foto Penuh | `DetailTempatScreen` | US-01 hero foto + galeri + tombol rute; tab Ringkasan (statistik, tips, tentang, jam buka, US-05 kisah, kalender acara, template), Cuaca (7 hari), Sekitar (peta OSM + kuliner Xplor) | `GET /places/{id}`, `GET /templates?place_id`, `GET /weather?date&end_date`, Orkestrasi: `/context/stories`, `/context/events`, `/context/food`, tile OSM |
| 20 Buat Itinerary — Timeline | `BuatItineraryScreen` | US-02 kotak Titik awal (cari) / Tanggal / Durasi (hari + batas jam ≥ 3) lewat lembar bawah, chip moda, timeline tempat terpilih | Nominatim (pencarian titik awal), validasi lokal |
| 14 Menyusun | `MenyusunScreen` | US-02 | `POST /itineraries` |
| 19 Detail Itinerary — Timeline | `DetailItineraryScreen` | kartu ringkasan foto; tab Itinerary (semua hari dalam satu timeline, cuaca, RAIN_RISK, pengumuman acara), Tempat, Cuaca, Peta (OSM + OSRM); US-04 kunci & ubah urutan, US-06 bagikan, hapus | `GET`/`PATCH`/`DELETE /itineraries/{id}`, `POST /itineraries/{id}/share`, Orkestrasi: `/context/events` |
| 13 Usulan Pengganti | `UsulanPenggantiScreen` (modal) | US-03 RAIN_RISK | `POST /itineraries` (rencana baru dengan stop pengganti) |
| 22 Rencana Saya — Kartu Foto | `RencanaSayaScreen` (tab) | tab Semua/Draft/Selesai, kartu foto rencana terdekat ("Berangkat N hari lagi"), rencana lainnya, tekan lama untuk hapus | `GET /itineraries`, `DELETE /itineraries/{id}` |
| 07 Template | `TemplateScreen` (tab) | US-06 template & rute unggulan mitra | `GET /templates` |
| 09 Profil | `ProfilScreen` (tab) | akun, menu admin | – |
| 16 Admin Tambah Tempat | `AdminTambahTempatScreen` | aturan bisnis 9 | `POST /places` (JWT admin) |
| – | `TentangScreen` | nama & NIM tim (latihan M5) | `GET /health` |

## 3. Komponen reusable

Satu file berisi satu komponen (`export default`). Warna selalu diambil dari `COLORS`, dan ukuran mengikuti Figma (frame 390 dp, skala 1×, jadi angka di Figma sama dengan dp).

| Komponen | Komponen Figma | Dipakai di | Props utama |
|---|---|---|---|
| `Button` | Button/Primary · Secondary · Ghost | semua layar | `title`, `variant` (primary, secondary, accent, outline, ghost, danger), `size`, `icon`, `loading`, `disabled`, `onPress` |
| `CustomInput` | Input/Field · Input/Search | Auth, Jelajahi, Buat Itinerary, Admin | `label`, `error`, `hint`, `icon`, `rounded`, `multiline`, `secureTextEntry` (+ semua props TextInput) |
| `HeaderBar` | Nav/AppBar | semua layar | `title`, `subtitle`, `onBack`, `right`, `large` |
| `Chip` · `CategoryChips` | Chip/Default · Chip/Selected | Jelajahi, Template, Rencana Saya, Admin | `items`, `selected`, `onSelect`, `multi`, `wrap` |
| `Badge` · `CategoryBadge` | Badge/Outdoor · Category · Mitra | kartu tempat, detail, template | `label`, `tone` / `category` |
| `PlacePhotoCard` | Card/PlacePhoto | Jelajahi | `place`, `distanceM`, `selected`, `onPress`, `onToggleSelect` (tombol hati) |
| `HeroCard` | kartu foto lebar | Detail Itinerary, Rencana saya, Buat Itinerary | `place`, `eyebrow`, `title`, `subtitle`, `chips`, `topLeft`, `topRight`, `onPress`, `onLongPress` |
| `UnderlineTabs` | tab teks + titik ungu | Detail Tempat, Detail Itinerary, Rencana saya | `items`, `value`, `onChange` |
| `FabTabBar` | Nav/BottomBar-FAB | AppNavigator | `icons`, `onFabPress`, `fabBadge` (+ props bawaan tabBar) |
| `FieldTile` | kotak isian | Buat Itinerary | `icon`, `label`, `value`, `onPress`, `error` |
| `TipsCard` | Tips kunjungan | Detail Tempat | `title`, `items` |
| `ForecastRow` | baris prakiraan | Detail Tempat, Detail Itinerary | `weather`, `label`, `warnOutdoor` |
| `DashedButton` | tombol tambah | Buat Itinerary | `title`, `icon`, `onPress` |
| `GradientScrim` | gradasi foto | PlacePhotoCard, HeroCard, Detail Tempat | `from`, `to`, `start` |
| `PlaceCard` | Card/Place | (cadangan, versi daftar lama) | `place`, `onPress`, `selected`, `onToggleSelect` |
| `StopItem` | Item/Stop (timeline) | Detail Itinerary | `stop`, `index`, `leg`, `isLast`, `editing`, `onMoveUp/Down`, `onToggleLock` — titik + garis, foto, gembok |
| `WeatherChip` | Weather/Chip | Detail Itinerary | `weather` |
| `RainAlert` | Alert/RainRisk | Detail Itinerary | `probability`, `alternativesCount`, `onPress` |
| `DayTabs` | Tab/Day-Active · Default | Detail Itinerary | `count`, `selected`, `onSelect` |
| `ContextCard` | Card/Context | Detail Tempat (kisah) | `kind` (kisah, acara, kuliner), `title`, `source` |
| `EventCard` | Card/Context (acara) | Detail Tempat | `event` (`title`, `date`, `time`, `summary`), `onPress` — kotak tanggal ala kalender |
| `EventAnnouncement` | Alert acara | Jelajahi, Detail Tempat, Detail Itinerary | `title`, `events`, `max`, `onPressEvent` — tidak tampil bila tidak ada acara |
| `XplorCard` | Card/Context (kuliner) | Jelajahi | `items`, `loading`, `error`, `onPressItem` — satu kartu kuliner Xplor Bandung |
| `TemplateCard` | Card/Template | Template, Detail Tempat | `template`, `coverPlace`, `width` |
| `SectionHeader` | SectionHeader | Jelajahi, Buat Itinerary, Template | `title`, `count`, `actionLabel`, `onAction` |
| `OsmMap` | peta (layar 03 & 05) | Detail Tempat, RouteMap | `markers`, `line`, `dashed`, `height` — tile OpenStreetMap digambar dengan `<Image>` + garis/penanda react-native-svg, tanpa library native |
| `RouteMap` | peta rute (layar 05) | Detail Itinerary | `stops`, `start`, `travelMode`, `height` — garis jalan dari OSRM, jatuh ke garis putus-putus bila OSRM tidak terjangkau |
| `PlaceSearchInput` | Input/Search | Buat Itinerary (titik awal) | `label`, `value`, `onChange`, `localOptions`, `error` — saran lokal + Nominatim (debounce 700 ms) |
| `FillMeter` | – | Buat Itinerary | `perDayMin`, `maxHours`, `status` (`kurang` / `pas` / `lebih`) |
| `StateView` | – | semua daftar | `loading`, `error`, `onRetry`, `empty`, `emptyTitle` (tiga kondisi wajib M7) |
| `ServiceErrorCard` | layar 15 | cadangan untuk layanan mitra | `title`, `message`, `onRetry` |
| `Screen` · `BottomBar` | kerangka layar | semua layar | `header`, `footer`, `maxWidth`, `keyboard`, `onRefresh` |
| lainnya | – | – | `AppText`, `Icon`, `IconButton`, `IconBox`, `Card`, `ListRowCard`, `MenuItem`, `InfoNote`, `Segmented`, `Stepper`, `DateStrip`, `ToggleRow`, `StepList`, `BottomSheet`, `StatTile`, `Avatar`, `SelectedPlaceRow`, `PlaceImage`, `Illustration` |

## 4. Token desain

`src/theme/` adalah salinan langsung Variables & Text styles di Figma (koleksi **Bolang Tokens**). Untuk mengganti tema, cukup ubah file di folder ini.

| Peran | Warna | Variabel Figma | Dipakai untuk |
|---|---|---|---|
| `primary` | `#1F8A63` | color/green/500 | CTA, tab aktif, chip terpilih |
| `accent` | `#6D5AD6` | color/purple/500 | stop terkunci & stop terakhir di peta, kisah budaya |
| `info` | `#3C7DD9` | color/semantic/rain | cuaca, kategori curug |
| `warning` | `#E39A2B` | color/semantic/warn | RAIN_RISK, tidak terjadwal, label mitra |
| `danger` | `#E2563F` | color/semantic/danger | keluar, galat |

Tone (pasangan latar + teks) mengikuti variabel alias di Figma: `category/*` (curug biru, situs sejarah ungu, kawah amber, alam hijau), `context/*` (kisah ungu, acara amber, kuliner hijau), dan `status/*` (draft ungu, selesai hijau, perlu disegarkan amber). Font **Plus Jakarta Sans** (400/500/600/700) dimuat lewat `@expo-google-fonts/plus-jakarta-sans`. Ukurannya mengikuti text style Figma: Display 30, H1 24, H2 20, H3 17, Title 15, Body 14, Small 13, Label 13, Caption 11.

## 5. Integrasi API

Base URL dibaca dari `.env` (`EXPO_PUBLIC_API_URL`). Setiap request punya batas waktu 12 detik dan bisa dibatalkan (tombol "Batalkan" di layar Menyusun memakai `AbortController`).

**Microservice Jelajah Rute** (kontrak di README backend):

| Fungsi di `ApiService.js` | Method & path | Auth |
|---|---|---|
| `login`, `register`, `getMe` | `POST /auth/login`, `POST /auth/register`, `GET /auth/me` | – / JWT |
| `getPlaces(params)` | `GET /places?category&region_code&outdoor&page&limit` (diambil sekali, `limit=100`, lalu difilter di aplikasi) | Publik |
| `getPlace(id)`, `createPlace(token, place)` | `GET /places/{id}`, `POST /places` | Publik / JWT admin |
| `createItinerary`, `getItineraries`, `getItinerary`, `updateItinerary`, `deleteItinerary`, `shareItinerary` | `/itineraries` (POST, GET, GET id, PATCH id, DELETE id, POST id/share) | JWT |
| `getTemplates(params)` | `GET /templates?place_id&days` | Publik |
| `getWeather`, `estimateRoute`, `health` | `GET /weather`, `POST /route/estimate`, `GET /health` | Publik |

Galat `{"error":"KODE","message":"..."}` diubah menjadi pesan ramah dalam Bahasa Indonesia di `src/services/errors.js` (misalnya `INVALID_CREDENTIALS` menjadi "Email atau kata sandi salah."). Galat 401 (`TOKEN_EXPIRED`) lewat `withAuth()` di AuthContext akan mengeluarkan pengguna secara otomatis.

**Orkestrasi Rencana** (`EXPO_PUBLIC_ORCHESTRATOR_URL`). Ini **kontrak usulan** dari sisi aplikasi dan perlu disepakati dengan layanan integrasi:

| Fungsi | Method & path | Respons yang diharapkan |
|---|---|---|
| `getStories(regionCodes)` | `GET /context/stories?region_codes=32.17,32.73` | `[{ id, title, summary, region_code }]` (diteruskan dari Kisah & Kalender Budaya) |
| `getEvents(regionCode, from, to, placeId)` | `GET /context/events?region_code&from&to&place_id` (`region_code` kosong = seluruh Bandung Raya) | `[{ id, title, date, time?, summary, region_code, place_id? }]` |
| `getNearbyFood(lat, lon)` | `GET /context/food?lat&lon&radius_m` | `[{ id, name, cuisine, distance_m, open_now }]` (NearbyFood dari Xplor Bandung) |

Jika `EXPO_PUBLIC_ORCHESTRATOR_URL` kosong, kisah, kalender acara, dan kartu Xplor menampilkan pesan "tidak tersedia", sedangkan pengumuman acara disembunyikan. Aplikasi tidak crash.

**OpenStreetMap** (`src/services/OsmService.js`). Dipanggil langsung dari aplikasi, tanpa API key:

| Kebutuhan | Layanan & URL bawaan | Variabel `.env` (opsional) |
|---|---|---|
| Gambar peta | tile `https://tile.openstreetmap.org/{z}/{x}/{y}.png` | `EXPO_PUBLIC_OSM_TILE_URL` |
| Garis rute mengikuti jalan | OSRM `GET /route/v1/{driving|foot}/{lon,lat;...}?overview=full&geometries=geojson` di `https://router.project-osrm.org` | `EXPO_PUBLIC_OSRM_URL` |
| Pencarian titik awal | Nominatim `GET /search?q&format=jsonv2&viewbox=<Bandung Raya>&bounded=1` di `https://nominatim.openstreetmap.org` | `EXPO_PUBLIC_NOMINATIM_URL` |

Setiap permintaan membawa `User-Agent` aplikasi sesuai kebijakan OSM, pencarian diberi jeda 700 ms (batas ±1 permintaan/detik), dan peta menampilkan atribusi "© OpenStreetMap contributors". Server publik ini untuk pemakaian ringan (demo/kuliah); untuk produksi ganti URL ke server sendiri lewat `.env`.

## 6. State & navigasi

| State | Lokasi | Isi |
|---|---|---|
| Sesi login | `AuthContext` | `token`, `user`, `isAdmin`, `login`, `register`, `logout`, `withAuth`, status onboarding. Token disimpan di `expo-secure-store` sehingga pengguna tetap masuk. |
| Rencana yang disusun | `PlanContext` | `selectedIds`, `toggle`, `add`, `remove`, `replace` (dari template), `count` (badge tab Rencana) |
| Form | `useForm` | `values`, `errors`, `handleChange`, `setValue`, `handleSubmit`, `reset` |
| Data server | `useApi` | `data`, `loading`, `refreshing`, `error`, `refetch` (loading, error + Coba lagi, pull-to-refresh) |

```
Stack.Navigator
├── Onboarding              (setiap aplikasi dibuka dalam keadaan belum login)
├── Main → Tab.Navigator    Jelajahi | Rencana | Template | Profil
├── Auth
├── DetailTempat · BuatItinerary · Menyusun · DetailItinerary
├── UsulanPengganti         (transparentModal, lembar bawah)
└── AdminTambahTempat · Tentang
```

## 7. Responsive & aksesibilitas

- `useResponsive()` (memakai `useWindowDimensions`) menentukan jumlah kolom: Jelajahi 1/2/3 kolom dan Template 1/2/3 kolom untuk HP / layar ≥ 600 dp / tablet ≥ 768 dp. `FlatList` memakai `key={numColumns}`.
- Konten dibatasi `MAX_WIDTH` (form 560, daftar 760, grid 1120) dan dipusatkan, jadi tetap rapi di tablet, HP lipat, landscape (`orientation: "default"`), dan web.
- Header & tombol bawah memakai `useSafeAreaInsets` (notch dan home indicator). Gambar memakai `width: '100%'` + `aspectRatio`. `OsmMap` membaca lebarnya lewat `onLayout` lalu menghitung zoom agar semua titik muat.
- Area sentuh minimal 44 dp, setiap tombol ikon punya `accessibilityLabel`, chip/segmen memakai `accessibilityState`, dan teks dibatasi `maxFontSizeMultiplier={1.4}` agar tata letak tidak pecah saat font sistem diperbesar.
- Performa: `memo(PlaceCard)`, `memo(StopItem)`, filter dengan `useMemo`, serta `initialNumToRender` & `windowSize` pada FlatList.

## 8. Menjalankan

Prasyarat: Node.js LTS, Expo Go versi SDK 58 di HP, serta HP & laptop di Wi-Fi yang sama.

```bash
cd mobile                       # dari root repo
npm install
npx expo install --fix          # samakan versi paket native dengan SDK Expo yang terpasang
cp .env.example .env            # isi EXPO_PUBLIC_API_URL (default sudah https://bertigasamatitut.stei.fun/api)
npx expo start -c               # scan QR dengan Expo Go
```

Tanpa server (demo / mengerjakan UI): set `EXPO_PUBLIC_USE_DUMMY=true` di `.env`, lalu `npx expo start -c`. Akun dummy `demo@bolang.id` / `bolang2026` berperan admin agar layar Admin bisa dicoba.

**Akun demo server (peran user):** `demo@bolang.id` / `bolang2026` (tombol "Isi akun demo" di layar Masuk).

| Masalah | Solusi |
|---|---|
| `Network request failed` | Buka `https://bertigasamatitut.stei.fun/api/health` di browser HP. Cek `.env` lalu `npx expo start -c` |
| "Project is incompatible with this version of Expo Go" | Perbarui Expo Go, atau jalankan `npx expo install --fix` |
| Kisah / acara / Xplor "tidak tersedia" | `EXPO_PUBLIC_ORCHESTRATOR_URL` belum diisi atau layanan integrasi mati. Bagian lain tetap jalan |
| Peta abu-abu / "Peta tidak dapat dimuat" | HP tidak bisa membuka `tile.openstreetmap.org` (cek internet HP, VPN, atau jaringan kampus yang memblokir). Garis rute tetap tampil putus-putus bila OSRM tidak terjangkau |
| HP tidak terhubung | `npx expo start --tunnel` |

## 9. Testing

```bash
npm test          # mode watch
npm run test:ci   # sekali jalan
```

| File | Isi | Jumlah |
|---|---|---|
| `validators-test.js` | form akun, form itinerary (tanggal ≤ 15 hari, 1–7 hari), form tempat (koordinat Bandung Raya, kode Kemendagri, jam) | 13 |
| `format-test.js` | tanggal Indonesia, label "Hari ini/Besok", jarak, durasi, ikon cuaca, parser jam buka | 10 |
| `itinerary-test.js` | judul, leg, `moveItem` immutable, payload PATCH, ganti stop RAIN_RISK, status, perkiraan isi batas jam & validasi minimal 3 jam | 9 |
| `mapTiles-test.js` | proyeksi Web Mercator, zoom otomatis, tile menutupi layar, URL tile OSM | 4 |
| `OsmService-test.js` | `fetch` tiruan: URL OSRM (lon,lat) & GeoJSON, rute tidak ditemukan, Nominatim dibatasi Bandung Raya | 4 |
| `ApiService-test.js` | `fetch` tiruan: query, login, pesan galat ramah, Bearer token, jaringan putus, orkestrasi belum diatur | 7 |
| `Button-test.js` · `CustomInput-test.js` | render, tekan, disabled, loading, pesan error, ketikan | 6 |

Contoh test case untuk laporan pengujian (Modul 8):

| ID | Skenario | Langkah | Hasil yang diharapkan |
|---|---|---|---|
| TC-01 | Memuat katalog | Buka tab Jelajahi | Spinner, lalu daftar tempat dari server |
| TC-02 | Filter & cari | Ketuk chip "Curug", ketik "dago" | Hanya Curug Dago yang tampil |
| TC-03 | Server mati | Matikan gateway lalu tarik untuk refresh | Pesan galat + tombol "Coba lagi" |
| TC-04 | Validasi masuk | Isi email "sari@" lalu Masuk | "Format email tidak valid" |
| TC-05 | Buat itinerary | Pilih 5 tempat, 2 hari, cari titik awal "Gedung Sate", lalu Susun | Layar Menyusun, lalu Detail per hari dengan waktu tiba dalam jam buka dan peta OSM |
| TC-05b | Batas jam belum terisi | Pilih 1 tempat, batas 6 jam, lalu Susun | Bilah perkiraan kuning + pesan "Tempat terpilih baru mengisi ±…", rencana tidak dikirim |
| TC-06 | Tidak terjadwal | Pilih 7 tempat, 1 hari | Tempat yang tak muat tampil beserta alasan |
| TC-07 | RAIN_RISK | Buka hari dengan peluang hujan ≥ 70% | Banner RAIN_RISK, lalu lembar usulan pengganti indoor ≤ 10 km |
| TC-08 | Kunci & ubah urutan | Ubah urutan, kunci stop, lalu Simpan | `PATCH` terkirim, urutan baru & ikon kunci ungu |
| TC-09 | Bagikan template | Tandai selesai, lalu Bagikan template | Muncul di tab Template tanpa data pribadi |
| TC-10 | Layanan mitra mati | Kosongkan URL orkestrasi, buka Jelajahi & Detail Tempat | Pengumuman acara tidak tampil, kartu Xplor & kalender acara berisi "tidak tersedia", katalog tetap normal |
| TC-11 | Token kedaluwarsa | Tunggu lebih dari 1 jam, buka Rencana | Keluar otomatis + ajakan masuk |
| TC-12 | Responsif | Buka di tablet / web lebar | Jelajahi 2–3 kolom, konten di tengah |

## 10. Build APK

```bash
npm install -g eas-cli
eas login
eas build:configure                    # menautkan proyek ke akun expo.dev
eas build -p android --profile preview # hasil: file .apk
```

Profil `preview` di `eas.json` sudah berisi `EXPO_PUBLIC_API_URL=https://bertigasamatitut.stei.fun/api` karena APK tidak membaca `.env` laptop dan memblokir http biasa. Isi juga `EXPO_PUBLIC_ORCHESTRATOR_URL` jika layanan integrasi sudah online. Untuk versi berikutnya, naikkan `version` & `android.versionCode` di `app.json`.