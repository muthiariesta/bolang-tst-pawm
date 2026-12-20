# Bolang · Aplikasi Mobile (PWAM)

Aplikasi mobile Bolang, terhubung ke backend Bolang API di STB. Fungsinya menyusun itinerary wisata N hari di Bandung Raya dengan memperhitungkan jarak, waktu tempuh, jam buka, dan cuaca, lengkap dengan tempat makan dari Bandung Xplore dan jasa agen wisata. Dibangun dengan React Native + Expo dan mengikuti struktur materi praktikum II3140 (KatalogKu, Modul 1–10).

| | |
|---|---|
| Kelas | II3160 TST × II3140 PWAM, K01 |
| Tim | Muthia Ariesta Anggraeni (18224045, Backend TST) · Benedicta Sherin Chyntia Putri (18224065, Mobile PWAM) |
| Tech stack | Expo SDK 58 · React Native · React Navigation 7 (native-stack + bottom-tabs) · Context API · react-native-webview (peta Leaflet) · Jest + React Native Testing Library |
| Backend | `https://bertigasamatitut.stei.fun/api` (lihat [backend/README.md](../backend/README.md)) |
| Desain | [Figma: TSTxPAWM](https://www.figma.com/design/SylhCAFnEDlnvJbvZssuuE/TSTxPAWM) (halaman HiFi: Design System, Components, dan section **04 · Screens — Final (kode v1.1.0)** yang sama dengan kode versi ini) |
| Package | `id.ac.itb.s18224065.bolang` |
| Versi | 1.1.0 |

Dokumen ini membahas aplikasi di folder `mobile/`. Gambaran proyek secara utuh ada di [README utama](../README.md), dan microservice yang dipanggil aplikasi ada di [backend/README.md](../backend/README.md).

## 1. Arsitektur

```
 HP (Expo Go / APK)                         Server
┌───────────────────────────┐   HTTPS   ┌───────────────────────────────────────┐
│ screens/  ←  components/  │──────────▶│ Bolang API (STB, Cloudflare Tunnel)   │
│     │          theme/     │           │ /places /itineraries /templates /auth │
│ context/ (Auth, Plan,     │           │ /weather /route/estimate              │
│   Location, Dialog, Toast)│           │ /agents /agent-applications /bookings │
│     │                     │   HTTPS   ├───────────────────────────────────────┤
│ services/ApiService.js ───┼──────────▶│ Orkestrasi Rencana (di luar STB)      │
│     └─ mockApi.js (dummy) │           │ kisah & acara → Kisah & Kalender Budaya│
│                           │           │ kuliner terdekat → Bandung Xplore     │
│                           │   HTTPS   ├───────────────────────────────────────┤
│                       ────┼──────────▶│ Bandung Xplore (publik, tanpa key)    │
│                           │           │ GET /places/{id} → Detail Kuliner     │
│ services/OsmService.js ───┼──────────▶├───────────────────────────────────────┤
│ InteractiveMap (WebView)  │           │ OpenStreetMap: tile · OSRM · Nominatim│
└───────────────────────────┘           └───────────────────────────────────────┘
```

- Semua panggilan server lewat `src/services/ApiService.js` (Bolang API, orkestrasi, dan Bandung Xplore) dan `src/services/OsmService.js` (layanan terbuka OpenStreetMap). Tidak ada URL API di file screen.
- Layanan inti (Bolang API) tidak pernah memanggil layanan tim lain. Kisah, acara, dan kuliner terdekat diambil dari **Orkestrasi Rencana**, dan setiap bagiannya dimuat terpisah. Jika satu layanan mati, hanya bagian itu yang menampilkan pesan "belum tersedia".
- **Detail Kuliner** dilengkapi langsung dari API publik Bandung Xplore (`GET /places/{id}`, tanpa API key). Tempat makan yang dipilih dikirim ke Bolang API sebagai stop makan (`POST /itineraries/{id}/meals`), hari dan posisinya dipilih di aplikasi (`utils/mealPlacement.js`) dari jam buka dan lama kunjungan.
- **Mode dummy** (`EXPO_PUBLIC_USE_DUMMY=true`) mengganti server dengan `mockApi.js`. Bentuk respons dan aturan penjadwalannya sama, jadi aplikasi bisa didemokan tanpa STB.

Struktur folder (mengikuti slide "Struktur Folder Akhir"):

```
mobile/
├── App.js                 Provider (SafeArea, Auth, Location, Plan, Dialog, Toast) + font + AppNavigator
├── index.js               registerRootComponent
├── app.json               nama, ikon, splash, package, version & versionCode (M2, M9)
├── eas.json               profil build APK + URL API https (M9, M10)
├── .env.example           EXPO_PUBLIC_API_URL, EXPO_PUBLIC_ORCHESTRATOR_URL, EXPO_PUBLIC_USE_DUMMY (+ opsional URL Xplore & OSM)
├── assets/                ikon, adaptive icon, splash, ilustrasi @1x/@2x/@3x, foto tempat
├── __tests__/             38 file unit & component test (M8)
└── src/
    ├── theme/             colors, typography, spacing, layout (token Figma)
    ├── components/        83 komponen reusable (M3, M4)
    ├── screens/           22 layar (M4–M7)
    ├── navigation/        AppNavigator (Stack + Tab), routes, itineraryNav (reset tumpukan) (M5)
    ├── context/           AuthContext, PlanContext, LocationContext, DialogContext, ToastContext (M6, M7)
    ├── hooks/             useForm, useApi, useResponsive, useApplicationReview, useAutoAdvance (M6)
    ├── utils/             validators, format, openingHours, itinerary, mealPlacement, agentOrder, explore, food,
    │                      events, stories, weather, geo, mapTiles, mapHtml, greeting, appEvents (M6)
    ├── services/          ApiService, OsmService, errors, storage, mockApi, agentStore (M7)
    └── data/              categories, constants, dummy, agents, placeImages (M4)
```

## 2. Layar & user story

Kode frame di kolom Figma mengikuti section **04 · Screens — Final (kode v1.1.0)**; beberapa frame (pop-up, lembar bawah, status) berada di dalam layar yang sama di `src/screens/`. Tab bar (`FabTabBar`) punya tiga bentuk:

- **Wisatawan:** Jelajahi | Rencana | (+) | Template | Profil. Tombol + membuka Buat Itinerary dan menampilkan jumlah tempat + kuliner terpilih.
- **Admin:** tab yang sama, tetapi tombol + menjadi "Tambah tempat".
- **Mode Agen** (akun agen yang memilih mode Agen di Profil): Pesanan | Riwayat | Profil, tanpa tombol +.

Layar lain dibuka di atas tab lewat Stack.

**Wisatawan**

| Figma | Screen | User story | Endpoint |
|---|---|---|---|
| A1 Onboarding | `OnboardingScreen` | – | – |
| A2–A5 Masuk, Daftar, izin lokasi | `AuthScreen` | Akun & peran | `POST /auth/login`, `POST /auth/register`, `GET /auth/me` |
| B1–B3 Jelajahi | `JelajahiScreen` (tab) | US-01 cari + filter Indoor/Outdoor, chip kategori (termasuk Kuliner), banner acara budaya, carousel "Paling dekat denganmu", hati = tambah ke rencana | `GET /places`, Orkestrasi: `/context/events`, `/context/food` |
| B4–B6, B9 Detail Tempat | `DetailTempatScreen` | US-01 hero foto + galeri + tombol rute; tab Ringkasan (statistik, tips, tentang, jam buka, US-05 kisah, kalender acara, template), Cuaca (7 hari), Sekitar (peta + kuliner terdekat) | `GET /places/{id}`, `GET /templates?place_id`, `GET /weather`, Orkestrasi: `/context/stories`, `/context/events`, `/context/food` |
| B7–B8, B10 Detail Kuliner | `DetailKulinerScreen` | Ringkasan (jam buka hari ini, jarak, harga, lama kunjungan, info sebelum datang, menu andalan, alamat, tempat wisata terdekat), Peta, tambah ke rencana | Bandung Xplore `GET /places/{id}`, `GET /places` |
| C1–C4 Buat Itinerary | `BuatItineraryScreen` | US-02 Titik awal (cari / Posisi saya) / Tanggal / Durasi (hari + batas jam ≥ 3) lewat lembar bawah, chip moda, timeline tempat & kuliner terpilih, perkiraan durasi termasuk kuliner | Nominatim, lokasi perangkat, validasi lokal |
| C5–C6 Menyusun | `MenyusunScreen` | US-02 menyusun rencana, lalu kuliner dikirim satu per satu | `POST /itineraries`, `POST /itineraries/{id}/meals` |
| D1–D9 Detail Rencana | `DetailItineraryScreen` | kartu ringkasan foto, bagian Jasa agen; tab Itinerary (timeline semua hari, cuaca, RAIN_RISK, tidak terjadwal), Tempat, Cuaca, Peta (`InteractiveMap`); US-04 kunci & seret untuk ubah urutan, tambah tempat, segarkan jadwal, tandai selesai, US-06 bagikan, hapus | `GET`/`PATCH`/`DELETE /itineraries/{id}`, `POST /itineraries/{id}/places`, `POST /itineraries/{id}/share` |
| D10 Usulan pengganti | `UsulanPenggantiScreen` (modal) | US-03 RAIN_RISK: tempat ruang tertutup terdekat atau kuliner yang nyaman saat hujan | `POST /itineraries` (rencana baru dengan stop pengganti), `POST /itineraries/{id}/meals`, Orkestrasi: `/context/food` |
| E1–E2 Rencana Saya | `RencanaSayaScreen` (tab) | tab Semua/Draft/Selesai, kartu draft belum disusun, kartu foto rencana terdekat ("Berangkat N hari lagi"), rencana lainnya, hapus lewat ikon tempat sampah | `GET /itineraries`, `GET /itineraries/{id}`, `DELETE /itineraries/{id}` |
| E3–E4 Template | `TemplateScreen` (tab) | US-06 template dicari lewat nama tempat yang dilewati; template membawa kuliner | `GET /templates` |
| F1 Pilih agen wisata | `PilihAgenScreen` | daftar agen, tarif per jam + perkiraan biaya dari jam rencana, Hubungi (WhatsApp) / Pesan | `GET /agents`, `POST /agents/{id}/contact` |
| F2–F3 Formulir pesanan | `PesanAgenScreen` | pilih rencana, peserta, titik jemput, catatan; status pesanan tampil di Detail Rencana | `GET /agents/{id}`, `POST /bookings`, `GET`/`PATCH /bookings` |
| F4 Ajukan jadi agen | `AjukanAgenScreen` | ajukan jadi agen (tarif pemandu & transportasi per jam, minimal jam per hari), ajukan ulang setelah ditolak, lihat Data usaha | `POST /agent-applications`, `GET /agent-applications/me` |
| E5–E8, G8, H11 Profil | `ProfilScreen` (tab) | akun, status pengajuan agen, pilihan mode Wisatawan / Agen, menu admin | `GET /auth/me` |
| E9 Bantuan & tentang | `TentangScreen` | nama & NIM tim (latihan M5), status server, tautan Swagger | `GET /health` |

**Mode Agen**

| Figma | Screen | Isi | Endpoint |
|---|---|---|---|
| G1–G2 Pesanan masuk | `AgenPesananScreen` (tab) | tab Menunggu / Diterima, terima atau tolak (wajib alasan) | `GET /agent/bookings`, `PATCH /agent/bookings/{id}` |
| G3 Riwayat | `AgenRiwayatScreen` (tab) | tab Selesai / Ditolak, dikelompokkan per bulan keberangkatan | `GET /agent/bookings?status=riwayat` |
| G4–G7, G9 Detail pesanan | `AgenDetailPesananScreen` | rencana, peserta, titik jemput; WhatsApp wisatawan tampil setelah diterima; catat pembayaran; tandai selesai | `GET`/`PATCH /agent/bookings/{id}`, `PATCH /agent/bookings/{id}/payment` |

**Admin**

| Figma | Screen | Isi | Endpoint |
|---|---|---|---|
| H7–H8, H9–H10 Tambah / Edit tempat | `AdminTambahTempatScreen` | aturan bisnis 9; juga Edit Tempat bila dibuka dengan data tempat | `POST /places`, `PATCH /places/{id}` (JWT admin) |
| H2–H4 Detail pengajuan agen | `AdminDetailPengajuanScreen` | periksa data usaha, Setujui / Tolak (wajib alasan); dibuka dari Jelajahi tab Agen | `PATCH /admin/agent-applications/{id}` |
| H5–H6 Detail agen | `AdminDetailAgenScreen` | moderasi agen: hubungi atau hapus (ditolak server bila masih ada pesanan aktif) | `DELETE /admin/agents/{id}` |

## 3. Komponen reusable

Satu file berisi satu komponen (`export default`). Warna selalu diambil dari `COLORS`, dan ukuran mengikuti Figma (frame 390 dp, skala 1×, jadi angka di Figma sama dengan dp).

| Komponen | Komponen Figma | Dipakai di | Props utama |
|---|---|---|---|
| `Button` | Button/Primary · Secondary · Ghost | semua layar | `title`, `variant` (primary, secondary, accent, outline, ghost, danger), `size`, `icon`, `loading`, `disabled`, `onPress` |
| `CustomInput` | Input/Field · Input/Search | Auth, Jelajahi, Buat Itinerary, Admin, formulir agen | `label`, `error`, `hint`, `icon`, `rounded`, `multiline`, `secureTextEntry` (+ semua props TextInput) |
| `HeaderBar` | Nav/AppBar | semua layar | `title`, `subtitle`, `onBack`, `right`, `large` |
| `Chip` · `CategoryChips` | Chip/Default · Chip/Selected | Jelajahi, Template, Admin | `items`, `selected`, `onSelect`, `multi`, `wrap` |
| `Badge` · `CategoryBadge` | Badge/Outdoor · Category | kartu tempat, detail, template | `label`, `tone` / `category` |
| `PlacePhotoCard` · `FoodPhotoCard` | Card/PlacePhoto | Jelajahi, Detail Tempat | `place` / `food`, `distanceM`, `selected`, `onPress`, `onToggleSelect` (tombol hati) |
| `HeroCard` | kartu foto lebar | Detail Itinerary, Rencana saya, Buat Itinerary | `place`, `title`, `subtitle`, `chips`, `topLeft`, `topRight`, `onPress`, `onLongPress`, `onDelete` |
| `UnderlineTabs` · `LineTabs` | tab teks | Detail Tempat, Detail Itinerary, Rencana saya, layar agen | `items`, `value`, `onChange` |
| `FabTabBar` | Nav/BottomBar-FAB | AppNavigator | `icons`, `onFabPress`, `fabBadge`, `fabLabel`, `fab` (+ props bawaan tabBar) |
| `InteractiveMap` | peta | Detail Tempat, Detail Kuliner, Detail Itinerary | `markers`, `line`, `dashed`, `height`, `title` — Leaflet + tile OSM di dalam WebView, bisa dibuka layar penuh |
| `StopItem` | Item/Stop (timeline) | Detail Itinerary | `stop`, `index`, `leg`, `isLast`, `editing`, `dragHandlers`, `active`, `onToggleLock` — titik + garis, foto, gembok |
| `DraggableList` | – | Detail Itinerary (ubah urutan) | `items`, `keyOf`, `isLocked`, `onReorder`, `onDragChange`, `renderItem` — stop terkunci tidak ikut bergeser |
| `AddPlaceSheet` | lembar bawah | Detail Itinerary, Buat Itinerary | `visible`, `onPick`, `excludeIds`, `busyId` — tambah tempat dari Katalog Tempat |
| `RainAlert` | Alert/RainRisk | Detail Itinerary | `probability`, `weather`, `placeName`, `alternativesCount`, `onPress` |
| `WeatherChip` · `WeatherHero` | Weather/Chip · kartu cuaca | Detail Itinerary, Detail Tempat | `weather` / `days`, `selected`, `labels` |
| `DayTabs` | Tab/Day-Active · Default | Detail Itinerary | `count`, `selected`, `onSelect` |
| `AgentOrderSection` | Jasa agen | Detail Itinerary | `itinerary`, `navigation` — tawaran agen atau status pesanan rencana |
| `AgentCard` · `AgentOfferCard` · `OrderCard` · `ApplicationCard` | kartu agen, pesanan, pengajuan | Pilih Agen, layar agen, Jelajahi (admin) | `agent` / `order` / `application`, `onPress` |
| `AppModal` · `DeleteItineraryModal` · `ReasonDialog` | pop-up Bolang | konfirmasi, hapus, tolak dengan alasan | `visible`, `title`, `primary`, `secondary`, `onClose` |
| `ContextCard` · `EventCard` · `EventBannerCarousel` | Card/Context | Detail Tempat, Jelajahi | `kind` / `event`, `onPress` |
| `TemplateCard` | Card/Template | Template, Detail Tempat | `template`, `coverPlace`, `width` |
| `PlaceSearchInput` | Input/Search | Buat Itinerary (titik awal) | `label`, `value`, `onChange`, `localOptions`, `error` — saran lokal + Nominatim (debounce 700 ms) |
| `FillMeter` | – | Buat Itinerary | `perDayMin`, `maxHours`, `status` (`kurang` / `pas` / `lebih`) |
| `StateView` | – | semua daftar | `loading`, `error`, `onRetry`, `empty`, `emptyTitle` (tiga kondisi wajib M7) |
| `Screen` · `BottomBar` | kerangka layar | semua layar | `header`, `footer`, `maxWidth`, `keyboard`, `onRefresh` |
| lainnya | – | – | `AppText`, `Icon`, `IconButton`, `IconBox`, `Card`, `ListRowCard`, `MenuItem`, `InfoNote`, `Segmented`, `Stepper`, `DateStrip`, `ToggleRow`, `StepList`, `BottomSheet`, `StatTile`, `Avatar`, `AgentAvatar`, `SelectedPlaceRow`, `PlaceImage`, `Illustration`, `SelectField`, `CalendarModal`, `CategoryFilterModal`, `SpaceFilterModal`, `LocationPermissionModal`, `AnnouncementModal`, `CultureModals`, `TipsCard`, `ForecastRow`, `DashedButton`, `GradientScrim`, `SectionHeader`, `FieldTile`, `TemplateHint`, `FeatureBanner`, `AdminOnly`, `CardActions`, `AgentRow`, `AgentBusinessForm`, `XplorCard`, `ServiceErrorCard` |

Cadangan yang tidak dipakai di layar mana pun lagi: `OsmMap` dan `RouteMap` (peta lama dari tile `<Image>` + SVG, sudah digantikan `InteractiveMap`) serta `PlaceCard` (versi daftar lama).

## 4. Token desain

`src/theme/` adalah salinan langsung Variables & Text styles di Figma (koleksi **Bolang Tokens**). Untuk mengganti tema, cukup ubah file di folder ini.

| Peran | Warna | Variabel Figma | Dipakai untuk |
|---|---|---|---|
| `primary` | `#1F8A63` | color/green/500 | CTA, tab aktif, chip terpilih |
| `accent` | `#6D5AD6` | color/purple/500 | stop terkunci & titik mulai di peta, kisah budaya |
| `info` | `#3C7DD9` | color/semantic/rain | cuaca, kategori curug |
| `warning` | `#E39A2B` | color/semantic/warn | RAIN_RISK, tidak terjadwal, label mitra |
| `danger` | `#E2563F` | color/semantic/danger | keluar, hapus, galat |

Tone (pasangan latar + teks) mengikuti variabel alias di Figma: `category/*` (curug biru, situs sejarah ungu, kawah amber, alam hijau), `context/*` (kisah ungu, acara amber, kuliner hijau), dan `status/*` (draft ungu, selesai hijau, perlu disegarkan amber). Font **Plus Jakarta Sans** (400/500/600/700) dimuat lewat `@expo-google-fonts/plus-jakarta-sans`. Ukurannya mengikuti text style Figma: Display 30, H1 24, H2 20, H3 17, Title 15, Body 14, Small 13, Label 13, Caption 11.

## 5. Integrasi API

Base URL dibaca dari `.env` (`EXPO_PUBLIC_API_URL`). Setiap request punya batas waktu 12 detik dan bisa dibatalkan (tombol "Batalkan" di layar Menyusun memakai `AbortController`).

**Bolang API** (kontrak di README backend, v1.4):

| Fungsi di `ApiService.js` | Method & path | Auth |
|---|---|---|
| `login`, `register`, `getMe` | `POST /auth/login`, `POST /auth/register`, `GET /auth/me` | – / JWT |
| `getPlaces(params)` | `GET /places?category&region_code&outdoor&page&limit` (diambil sekali, `limit=100`, lalu difilter di aplikasi) | Publik |
| `getPlace`, `createPlace`, `updatePlace`, `deletePlace` | `GET /places/{id}`, `POST /places`, `PATCH /places/{id}`, `DELETE /places/{id}` | Publik / JWT admin |
| `createItinerary`, `getItineraries`, `getItinerary`, `updateItinerary`, `deleteItinerary`, `shareItinerary` | `/itineraries` (POST, GET, GET id, PATCH id, DELETE id, POST id/share) | JWT |
| `addPlaceToItinerary`, `addMeal` | `POST /itineraries/{id}/places`, `POST /itineraries/{id}/meals` | JWT |
| `getTemplates(params)`, `deleteTemplate` | `GET /templates?place_id&days`, `DELETE /admin/templates/{id}` | Publik / JWT admin |
| `getAgents`, `getAgent`, `contactAgent` | `GET /agents`, `GET /agents/{id}`, `POST /agents/{id}/contact` | Publik / JWT |
| `adminGetAgents`, `deleteAgent` | `DELETE /admin/agents/{id}` | JWT admin |
| `submitAgentApplication`, `getMyAgentApplication` | `POST /agent-applications`, `GET /agent-applications/me` | JWT |
| `adminGetApplications`, `adminApproveApplication`, `adminRejectApplication` | `GET /admin/agent-applications?status`, `PATCH /admin/agent-applications/{id}` | JWT admin |
| `createOrder`, `getMyOrders`, `cancelOrder` | `POST /bookings`, `GET /bookings`, `PATCH /bookings/{id}` | JWT |
| `getAgentOrders`, `getAgentOrder`, `acceptOrder`, `rejectOrder`, `completeOrder`, `updateOrderPayment` | `GET /agent/bookings?status`, `GET`/`PATCH /agent/bookings/{id}`, `PATCH /agent/bookings/{id}/payment` | JWT agen |
| `getWeather`, `getForecast`, `estimateRoute`, `health` | `GET /weather`, `POST /route/estimate`, `GET /health` | Publik |

Galat `{"error":"KODE","message":"..."}` diubah menjadi pesan ramah dalam Bahasa Indonesia di `src/services/errors.js` (misalnya `INVALID_CREDENTIALS` menjadi "Email atau kata sandi salah."). Galat 502/503/504/530 tanpa kode backend dianggap server/tunnel mati (`SERVER_DOWN`), dan 404/405 bawaan FastAPI dianggap endpoint belum tersedia (`NOT_AVAILABLE`). Galat 401 (`TOKEN_EXPIRED`) lewat `withAuth()` di AuthContext akan mengeluarkan pengguna secara otomatis, sedangkan server mati tidak menghapus sesi.

**Orkestrasi Rencana** (`EXPO_PUBLIC_ORCHESTRATOR_URL`, sekarang `https://bertigasamatitut-int.stei.fun/api`):

| Fungsi | Method & path | Respons |
|---|---|---|
| `getStories(regionCodes, placeId)` | `GET /context/stories?region_codes&place_id` | daftar kisah `{ id, title, summary, region_code }` (diteruskan dari Kisah & Kalender Budaya) |
| `getEvents(regionCode, from, to, placeId)` | `GET /context/events?region_code&from&to&place_id` (`region_code` kosong = seluruh Bandung Raya) | daftar acara `{ id, title, date, time?, summary, region_code, place_id? }` |
| `getNearbyFood(lat, lon, radiusM, limit)` | `GET /context/food?lat&lon&radius_m&limit` | daftar kuliner terdekat dari Bandung Xplore |

Jika `EXPO_PUBLIC_ORCHESTRATOR_URL` kosong atau layanannya mati, kisah, kalender acara, dan kuliner terdekat menampilkan pesan "tidak tersedia", sedangkan pengumuman acara disembunyikan. Aplikasi tidak crash.

**Bandung Xplore** (`EXPO_PUBLIC_XPLORE_URL`, opsional, bawaan `https://bebas.stei.site/api`):

| Fungsi | Method & path | Dipakai untuk |
|---|---|---|
| `getFoodDetail(id)` | `GET /places/{id}` | isi lengkap Detail Kuliner, serta jam buka & lama kunjungan untuk menempatkan stop makan |

API ini publik dan tanpa API key, jadi alamatnya aman ditaruh di aplikasi. Bila gagal, Detail Kuliner tetap menampilkan ringkasan dari orkestrasi.

**OpenStreetMap** (`src/services/OsmService.js` dan `InteractiveMap`). Dipanggil langsung dari aplikasi:

| Kebutuhan | Layanan & URL bawaan | Variabel `.env` (opsional) |
|---|---|---|
| Gambar peta | tile `https://a.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png` (Leaflet di dalam WebView) | `EXPO_PUBLIC_OSM_TILE_URL`, `EXPO_PUBLIC_CARTO_API_KEY` (bila memakai tile CARTO) |
| Garis rute mengikuti jalan | OSRM `GET /route/v1/{driving|foot}/{lon,lat;...}?overview=full&geometries=geojson` di `https://router.project-osrm.org` | `EXPO_PUBLIC_OSRM_URL` |
| Pencarian titik awal | Nominatim `GET /search?q&format=jsonv2&viewbox=<Bandung Raya>&bounded=1` di `https://nominatim.openstreetmap.org` | `EXPO_PUBLIC_NOMINATIM_URL` |

Setiap permintaan membawa `User-Agent` aplikasi sesuai kebijakan OSM, pencarian diberi jeda 700 ms (batas ±1 permintaan/detik), dan peta menampilkan atribusi "© OpenStreetMap contributors". Server publik ini untuk pemakaian ringan (demo/kuliah); untuk produksi ganti URL ke server sendiri lewat `.env`.

## 6. State & navigasi

| State | Lokasi | Isi |
|---|---|---|
| Sesi login | `AuthContext` | `token`, `user`, `isAdmin`, `isAgent`, `mode` (wisatawan / agen), `login`, `register`, `logout`, `withAuth`, `refreshUser`, status onboarding. Token & mode disimpan di `expo-secure-store` (cadangan memori bila tidak tersedia) sehingga pengguna tetap masuk. |
| Rencana yang disusun | `PlanContext` | `selectedIds`, `toggle`, `add`, `remove`, `replace` (dari template), `foods`, `toggleFood`, `removeFood`, `count` (tempat + kuliner, badge tombol +) |
| Posisi pengguna | `LocationContext` | izin lokasi, posisi terakhir (jarak di kartu, titik mulai "Posisi saya", penanda di peta) |
| Pop-up & notifikasi | `DialogContext`, `ToastContext` | `dialog.alert(...)` bergaya Bolang, `toast.show({ tone, message, detail })` |
| Form | `useForm` | `values`, `errors`, `handleChange`, `setValue`, `handleSubmit`, `reset` |
| Data server | `useApi` | `data`, `loading`, `refreshing`, `error`, `refetch` (loading, error + Coba lagi, pull-to-refresh) |

Perubahan data antarlayar diumumkan lewat `utils/appEvents.js` (itinerary, pesanan, pengajuan berubah), sehingga daftar di tab dimuat ulang tanpa menunggu fokus layar.

```
Stack.Navigator
├── Onboarding              (bila belum ada sesi login)
├── Main → Tab.Navigator    Wisatawan/Admin: Jelajahi | Rencana | (+) | Template | Profil
│                           Mode Agen:       Pesanan | Riwayat | Profil
├── Auth
├── DetailTempat · DetailKuliner · BuatItinerary · Menyusun · DetailItinerary
├── UsulanPengganti         (transparentModal, lembar bawah)
├── PilihAgen · PesanAgen · AjukanAgen · AgenDetailPesanan
├── AdminTambahTempat · AdminDetailAgen · AdminDetailPengajuan   (hanya terdaftar bila isAdmin)
└── Tentang
```

Setelah Menyusun atau pesanan agen terkirim, `navigation/itineraryNav.js` mengganti tumpukan menjadi [Rencana Saya, Detail Rencana], jadi tombol kembali tidak melewati lagi Buat Itinerary, Menyusun, atau formulir pesanan.

## 7. Responsive & aksesibilitas

- `useResponsive()` (memakai `useWindowDimensions`) menentukan jumlah kolom: Jelajahi dan Template 1/2/3 kolom, Rencana Saya 1/2 kolom, untuk HP / layar ≥ 600 dp / tablet ≥ 768 dp. `FlatList` memakai `key={numColumns}`.
- Konten dibatasi `MAX_WIDTH` (form 560, daftar 760, grid 1120) dan dipusatkan, jadi tetap rapi di tablet, HP lipat, landscape (`orientation: "default"`), dan web.
- Header & tombol bawah memakai `useSafeAreaInsets` (notch dan home indicator). Gambar memakai `width: '100%'` + `aspectRatio`.
- Area sentuh minimal 44 dp, setiap tombol ikon punya `accessibilityLabel`, chip/segmen memakai `accessibilityState`, toast diumumkan ke pembaca layar, onboarding menghormati pengaturan "kurangi gerak", dan teks dibatasi `maxFontSizeMultiplier={1.4}` agar tata letak tidak pecah saat font sistem diperbesar.
- Performa: `memo(StopItem)`, filter dengan `useMemo`, serta `initialNumToRender` & `windowSize` pada FlatList.

## 8. Menjalankan

Prasyarat: Node.js LTS, Expo Go versi SDK 58 di HP, serta HP & laptop di Wi-Fi yang sama.

```bash
cd mobile                       # dari root repo
npm install
npx expo install --fix          # samakan versi paket native dengan SDK Expo yang terpasang
cp .env.example .env            # URL Bolang API & orkestrasi sudah terisi
npx expo start -c               # scan QR dengan Expo Go
```

Tanpa server (demo / mengerjakan UI): set `EXPO_PUBLIC_USE_DUMMY=true` di `.env`, lalu `npx expo start -c`. Akun dummy (kata sandi semuanya `bolang2026`):

| Email | Peran di mode dummy |
|---|---|
| `demo@bolang.id` | admin (layar Admin bisa dicoba) |
| `wisata@bolang.id` | wisatawan biasa (bisa mengajukan jadi agen) |
| `agen@bolang.id` | wisatawan yang sudah jadi agen (bisa pindah ke mode Agen) |

**Akun demo server (peran user):** `demo@bolang.id` / `bolang2026` (tombol "Isi akun demo" di layar Masuk).

| Masalah | Solusi |
|---|---|
| `Network request failed` | Buka `https://bertigasamatitut.stei.fun/api/health` di browser HP. Cek `.env` lalu `npx expo start -c` |
| "Server sedang tidak bisa dihubungi" | STB atau Cloudflare Tunnel mati (respons 502/503/530). Sesi tetap tersimpan; coba lagi setelah server hidup |
| "Project is incompatible with this version of Expo Go" | Perbarui Expo Go, atau jalankan `npx expo install --fix` |
| Kisah / acara / kuliner "tidak tersedia" | `EXPO_PUBLIC_ORCHESTRATOR_URL` kosong atau layanan integrasi mati. Bagian lain tetap jalan |
| Peta kosong / "Peta tidak dapat dimuat" | HP tidak bisa membuka server tile atau `unpkg.com` (Leaflet). Cek internet HP, VPN, atau jaringan kampus yang memblokir |
| HP tidak terhubung | `npx expo start --tunnel` |

## 9. Testing

```bash
npm test          # mode watch
npm run test:ci   # sekali jalan
```

38 file, 254 test, semuanya lulus.

| Kelompok | File | Jumlah |
|---|---|---|
| Utilitas | `validators-test.js` (13), `format-test.js` (12), `itinerary-test.js` (12), `explore-test.js` (13), `mealPlacement-test.js` (6), `mapTiles-test.js` (4), `weatherGeo-test.js` (16), `agents-test.js` (9), `agentOrders-test.js` (5), `storyPlace-test.js` (5), `autoAdvance-test.js` (3), `itineraryNav-test.js` (3) | 101 |
| Layanan | `ApiService-test.js` (7), `OsmService-test.js` (4) | 11 |
| Context & navigasi | `AuthContext-test.js` (9), `DialogContext-test.js` (3), `LocationContext-test.js` (3), `ToastContext-test.js` (5), `AppNavigator-test.js` (6), `locationAsk-test.js` (3) | 29 |
| Komponen | `Button-test.js` (4), `CustomInput-test.js` (2), `photoCards-test.js` (5) | 11 |
| Layar wisatawan | `AuthScreen-test.js` (6), `OnboardingTentang-test.js` (6), `JelajahiScreen-test.js` (10), `DetailTempatTemplate-test.js` (1), `DetailKulinerScreen-test.js` (9), `BuatItineraryStart-test.js` (3), `planFoods-test.js` (2), `MenyusunScreen-test.js` (6), `DetailItineraryScreen-test.js` (11), `UsulanPengganti-test.js` (3), `RencanaSayaScreen-test.js` (8) | 65 |
| Layar agen & admin | `agentScreens-test.js` (17), `AgenRiwayatScreen-test.js` (5), `adminAgents-test.js` (8), `AdminTambahTempatScreen-test.js` (7) | 37 |

Yang sengaja tidak dites otomatis: isi peta di dalam WebView (`InteractiveMap`, `mapHtml`), komponen peta cadangan (`OsmMap`, `RouteMap`), dan `Illustration`. Peta diperiksa langsung di perangkat.

Contoh test case untuk laporan pengujian (Modul 8):

| ID | Skenario | Langkah | Hasil yang diharapkan |
|---|---|---|---|
| TC-01 | Memuat katalog | Buka tab Jelajahi | Spinner, lalu daftar tempat & kuliner |
| TC-02 | Filter & cari | Ketuk chip kategori Curug Dago, ketik "dago" | Hanya Curug Dago yang tampil |
| TC-03 | Server mati | Matikan gateway lalu tarik untuk refresh | Pesan galat + tombol "Coba lagi" |
| TC-04 | Validasi masuk | Isi email "sari@" lalu Masuk | "Format email tidak valid" |
| TC-05 | Buat itinerary | Pilih 5 tempat + 1 kuliner, 2 hari, titik awal "Gedung Sate", lalu Susun | Layar Menyusun, lalu Detail per hari dengan waktu tiba dalam jam buka, stop makan di jam makan, dan peta |
| TC-05b | Batas jam belum terisi | Pilih 1 tempat, batas 6 jam, lalu Susun | Bilah perkiraan kuning + pesan "Tempat terpilih baru mengisi ±…", rencana tidak dikirim |
| TC-06 | Tidak terjadwal | Pilih 7 tempat, 1 hari | Tempat yang tak muat tampil beserta alasan |
| TC-07 | RAIN_RISK | Buka hari dengan peluang hujan ≥ 70% | Banner RAIN_RISK, lalu lembar usulan pengganti ruang tertutup atau kuliner nyaman saat hujan |
| TC-08 | Kunci & ubah urutan | Ubah urutan (seret), kunci stop, lalu Simpan | `PATCH` terkirim, urutan baru & ikon kunci ungu |
| TC-09 | Bagikan template | Tandai selesai, lalu Bagikan template | Muncul di tab Template tanpa data pribadi, kuliner ikut tersimpan |
| TC-10 | Layanan mitra mati | Kosongkan URL orkestrasi, buka Jelajahi & Detail Tempat | Pengumuman acara tidak tampil, kuliner & kalender acara berisi "tidak tersedia", katalog tetap normal |
| TC-11 | Token kedaluwarsa | Tunggu lebih dari 1 jam, buka Rencana | Keluar otomatis + ajakan masuk |
| TC-12 | Responsif | Buka di tablet / web lebar | Jelajahi 2–3 kolom, konten di tengah |
| TC-13 | Pesan agen | Dari Detail Rencana: Pilih agen → Pesan → Kirim | Status "Menunggu" tampil di bagian Jasa agen |
| TC-14 | Agen menerima pesanan | Masuk sebagai agen, mode Agen → Pesanan → Terima | Pesanan pindah ke tab Diterima, WhatsApp wisatawan terlihat |
| TC-15 | Pengajuan agen | Wisatawan: Profil → Ajukan jadi agen; admin: Jelajahi tab Agen → Setujui | Akun wisatawan bisa pindah ke mode Agen |

## 10. Build APK

```bash
npm install -g eas-cli
eas login
eas build:configure                    # menautkan proyek ke akun expo.dev
eas build -p android --profile preview # hasil: file .apk
```

Profil `preview` di `eas.json` sudah berisi `EXPO_PUBLIC_API_URL` dan `EXPO_PUBLIC_ORCHESTRATOR_URL` (keduanya https) karena APK tidak membaca `.env` laptop dan memblokir http biasa. Jangan menaruh rahasia (JWT secret, kata sandi admin, token tunnel, API key mitra) di `.env` atau `eas.json`, karena semua `EXPO_PUBLIC_*` ikut tertanam di APK.

`eas.json` memakai `appVersionSource: "local"`, jadi versi diambil dari `app.json` dan tidak naik sendiri. Untuk setiap build baru, naikkan `android.versionCode` (1 → 2 → 3 …), dan naikkan `version` sesuai jenis perubahan: `1.0.x` untuk perbaikan bug, `1.x.0` untuk fitur baru. Samakan juga dengan `version` di `package.json` dan `APP_INFO.version` di `src/data/constants.js`. Versi saat ini **1.1.0** (`versionCode` 2): alur agen, kuliner Bandung Xplore di itinerary & template, dan titik mulai "Posisi saya".