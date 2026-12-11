// Logika murni untuk data itinerary dari API (POST/GET /itineraries).
// Bentuk data mengikuti README backend:
// { id, status, start_date, days, needs_refresh, day_plans: [{ date, weather, stops, legs, warnings }], unscheduled }
import { haversineKm } from './geo';

export const REASON_LABELS = {
  CLOSED_ON_DAY: 'Tutup pada hari kunjungan',
  OUTSIDE_OPENING_HOURS: 'Tidak bisa dikunjungi di dalam jam buka',
  DAY_LIMIT_EXCEEDED: 'Tak muat di hari mana pun: melebihi batas jam per hari',
};

export function reasonLabel(code) {
  return REASON_LABELS[code] || code || 'Tidak bisa dijadwalkan';
}

export function stopPlaceId(stop) {
  return stop?.place_snapshot?.id ?? stop?.place_id;
}

export function stopName(stop) {
  return stop?.place_snapshot?.name ?? stop?.name ?? stopPlaceId(stop);
}

export function allStops(itinerary) {
  return (itinerary?.day_plans || []).flatMap((d) => d.stops || []);
}

export function placeCount(itinerary) {
  return allStops(itinerary).length + (itinerary?.unscheduled?.length || 0);
}

// Judul tidak disimpan backend; dibuat dari nama stop (atau `title` jika ada).
// Judul dari daftar nama tempat: "A", "A & B", "A & 2 tempat lain"
export function titleFromNames(names, fallback) {
  const list = (names || []).filter(Boolean);
  if (!list.length) return fallback;
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]} & ${list[1]}`;
  return `${list[0]} & ${list.length - 1} tempat lain`;
}

export function itineraryTitle(itinerary) {
  if (itinerary?.title) return itinerary.title;
  return titleFromNames(allStops(itinerary).map(stopName), 'Itinerary baru');
}

// Template tidak punya kolom judul di database → judul disusun dari nama tempatnya,
// sama seperti judul itinerary. `byId` (katalog) dipakai bila API tidak mengirim `places`.
export function templateTitle(template, byId = {}) {
  if (template?.title) return template.title;
  const names = (template?.places?.length ? template.places.map((p) => p.name) : null) || (template?.place_ids || []).map((id) => byId[id]?.name);
  return titleFromNames(names, 'Template perjalanan');
}

// Tempat makan Bandung Xplore di template (field `meals`, tersedia setelah backend menyimpannya)
const FOOD_TYPE_LABEL = { makanan_berat: 'Makanan berat', jajanan: 'Jajanan', kafe: 'Kafe', oleh_oleh: 'Oleh-oleh', sentra_kuliner: 'Sentra kuliner' };
export function templateFoods(template) {
  return (template?.meals || [])
    .filter((m) => m?.xplore_id != null)
    .map((m) => ({
      id: m.xplore_id,
      xplore_id: m.xplore_id,
      name: m.name || 'Tempat makan',
      cuisine: FOOD_TYPE_LABEL[m.food_type] || m.food_type || null,
      ...(m.visit_min ? { visit_min_hint: m.visit_min } : {}),
      source: 'bandung-xplore',
    }));
}

// 'draft' | 'selesai' | 'refresh'
export function statusOf(itinerary) {
  if (itinerary?.needs_refresh) return 'refresh';
  return itinerary?.status === 'selesai' ? 'selesai' : 'draft';
}

export const STATUS_LABELS = { draft: 'Draft', selesai: 'Selesai', refresh: 'Perlu disegarkan' };

// legs[i].from = id stop sebelumnya ('start' untuk titik awal).
// Leg "ke stop berikutnya" = leg yang berangkat dari stop ini.
export function legAfterStop(dayPlan, stopIndex) {
  const stops = dayPlan?.stops || [];
  const legs = dayPlan?.legs || [];
  const id = stopPlaceId(stops[stopIndex]);
  const byFrom = legs.find((l) => l.from === id);
  if (byFrom) return byFrom;
  // cadangan: urutan legs sejajar dengan stops, dengan legs[0] dari titik awal
  return stopIndex + 1 < stops.length ? legs[stopIndex + 1] || null : null;
}

export function rainWarning(dayPlan) {
  return (dayPlan?.warnings || []).find((w) => w.code === 'RAIN_RISK') || null;
}

// Pindahkan item ke posisi `to`, tetapi item terkunci TIDAK ikut bergeser:
// hanya item tak-terkunci yang bertukar tempat di slot tak-terkunci. Item terkunci tidak bisa dipindah.
// `to` yang jatuh di slot terkunci dibulatkan ke slot tak-terkunci terdekat.
//   moveWithLocks(['a','B','c','d'], 0, 3, (x) => x === 'B') → ['c','B','d','a']
export function moveWithLocks(list, from, to, isLocked = (x) => Boolean(x?.locked)) {
  if (from === to || from < 0 || from >= list.length || isLocked(list[from])) return list;
  const free = list.map((x, i) => (isLocked(x) ? -1 : i)).filter((i) => i >= 0);
  const clamped = Math.max(0, Math.min(list.length - 1, to));
  const target = free.reduce((best, i) => (Math.abs(i - clamped) < Math.abs(best - clamped) ? i : best), free[0]);
  const items = free.map((i) => list[i]);
  const moved = moveItem(items, free.indexOf(from), free.indexOf(target));
  if (moved === items) return list;
  const out = [...list];
  free.forEach((slot, k) => {
    out[slot] = moved[k];
  });
  return out;
}

// Pindahkan item dalam array tanpa mengubah array asli (immutable).
export function moveItem(list, from, to) {
  if (to < 0 || to >= list.length || from === to) return list;
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

// Payload PATCH { order, locked } dari state editor (array hari berisi stop).
export function buildReorderPayload(days) {
  const stops = days.flat();
  return {
    order: stops.map(stopPlaceId),
    locked: stops.filter((s) => s.locked).map(stopPlaceId),
  };
}

// Semua place_id dalam itinerary (terjadwal + tidak terjadwal)
// Gabungan order dari server, stop terjadwal, dan tidak terjadwal (tanpa duplikat).
export function itineraryPlaceIds(itinerary) {
  return [
    ...new Set([
      ...(Array.isArray(itinerary?.order) ? itinerary.order : []),
      ...allStops(itinerary).map(stopPlaceId),
      ...(itinerary?.unscheduled || []).map((u) => u.place_id ?? u.place_snapshot?.id),
    ].filter(Boolean)),
  ];
}

// Nama semua tempat di itinerary (huruf kecil), untuk mencegah usulan bernama sama dengan stop yang sudah ada
export function itineraryPlaceNames(itinerary) {
  return [
    ...allStops(itinerary).map(stopName),
    ...(itinerary?.unscheduled || []).map((u) => u.name ?? u.place_snapshot?.name),
  ]
    .filter(Boolean)
    .map((n) => String(n).trim().toLowerCase());
}

// Semua place_id dalam itinerary (terjadwal + tidak terjadwal), dengan satu tempat diganti.
// Stop kuliner Xplore (id "xplore:21", place_snapshot.source) tidak ikut: bukan tempat di Katalog Tempat,
// dan backend menolak place_ids yang tidak ada di katalog (PLACE_NOT_FOUND). Kuliner dikirim ulang lewat /meals.
export function isMealStop(stop) {
  const id = String(stopPlaceId(stop) ?? '');
  return Boolean(stop?.place_snapshot?.source) || id.startsWith('xplore:');
}

export function replacePlaceIds(itinerary, oldId, newId) {
  const ids = Array.isArray(itinerary?.order) && itinerary.order.length
    ? itinerary.order
    : [
        ...allStops(itinerary).filter((s) => !isMealStop(s)).map(stopPlaceId),
        ...(itinerary?.unscheduled || []).map((u) => u.place_id ?? u.place_snapshot?.id).filter(Boolean),
      ];
  const replaced = ids.map((id) => (id === oldId ? newId : id));
  return [...new Set(replaced)];
}

// Usulan pengganti ruang tertutup (Risiko Hujan), dihitung dari Katalog Tempat terbaru:
// hanya tempat yang masih ada di katalog, ruang tertutup, berkoordinat, belum ada di itinerary,
// dan paling jauh maxKm dari tempat yang diganti. Tempat unggulan didahulukan, lalu yang terdekat.
export function indoorAlternatives(origin, places, excludeIds = [], { maxKm = 10, limit = 5, excludeNames = [] } = {}) {
  const lat = Number(origin?.lat);
  const lon = Number(origin?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
  const skip = new Set(excludeIds);
  const skipNames = new Set(excludeNames.map((n) => String(n).trim().toLowerCase()));
  return (places || [])
    .filter((p) => p && p.id && p.name && p.outdoor === false && !skip.has(p.id) && !skipNames.has(p.name.trim().toLowerCase()))
    .filter((p) => Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon)))
    .map((p) => ({ place_id: p.id, name: p.name, promoted: Boolean(p.promoted), distance_km: Math.round(haversineKm({ lat, lon }, { lat: Number(p.lat), lon: Number(p.lon) }) * 10) / 10 }))
    .filter((a) => a.distance_km <= maxKm)
    .sort((a, b) => b.promoted - a.promoted || a.distance_km - b.distance_km)
    .slice(0, limit);
}

export function firstStopCategory(itinerary) {
  return allStops(itinerary)[0]?.place_snapshot?.category;
}

export function totalDistanceM(dayPlan) {
  return (dayPlan?.legs || []).reduce((sum, l) => sum + (Number(l.distance_m) || 0), 0);
}

// ---- perkiraan isi jadwal (layar Buat Itinerary) -----------------------------
// Sama dengan fallback backend: jarak garis lurus × 1,3; mobil/motor 30 km/jam, jalan kaki 4,5 km/jam.
export const ROAD_FACTOR = 1.3;
// Perkiraan kasar di aplikasi; jadwal sebenarnya dihitung server (OSRM + faktor macet: mobil 1,5x, motor 1,2x).
export const TRAVEL_SPEED_KMH = { mobil: 22, motor: 28, driving: 22, walking: 4.5 };
export const DEFAULT_VISIT_MIN = 60;

export function travelMinutes(a, b, mode = 'driving') {
  const km = (haversineKm(a, b) || 0) * ROAD_FACTOR;
  return (km / (TRAVEL_SPEED_KMH[mode] || TRAVEL_SPEED_KMH.driving)) * 60;
}

// Perkiraan total menit (kunjungan + perjalanan) bila tempat dikunjungi berurutan dari yang terdekat.
// Tempat tanpa koordinat tetap dihitung waktu kunjungannya.
export function estimatePlan(places = [], start, mode = 'driving') {
  const visitMin = places.reduce((sum, p) => sum + (Number(p.default_visit_min) || DEFAULT_VISIT_MIN), 0);
  let travelMin = 0;
  if (start && start.lat != null) {
    let current = start;
    const left = places.filter((p) => p.lat != null && p.lon != null);
    while (left.length) {
      let best = 0;
      left.forEach((p, i) => {
        if (haversineKm(current, p) < haversineKm(current, left[best])) best = i;
      });
      travelMin += travelMinutes(current, left[best], mode);
      [current] = left.splice(best, 1);
    }
  }
  return { visitMin: Math.round(visitMin), travelMin: Math.round(travelMin), totalMin: Math.round(visitMin + travelMin) };
}

// Bandingkan perkiraan dengan kapasitas (hari × batas jam).
// 'kurang' = tempat belum cukup mengisi batas jam · 'lebih' = sebagian akan tidak terjadwal · 'pas'.
export function fillStatus({ totalMin = 0, days = 1, maxHours = 6, toleranceMin = 30 }) {
  const capacityMin = days * maxHours * 60;
  const perDayMin = days ? totalMin / days : totalMin;
  let status = 'pas';
  if (totalMin < capacityMin - toleranceMin * days) status = 'kurang';
  else if (totalMin > capacityMin + toleranceMin * days) status = 'lebih';
  return { status, capacityMin, perDayMin: Math.round(perDayMin), shortMin: Math.max(0, Math.round(capacityMin - totalMin)), overMin: Math.max(0, Math.round(totalMin - capacityMin)) };
}

// Label moda di kartu ringkasan. Backend hanya menyimpan driving/walking, jadi motor & mobil digabung.
export function travelModeLabel(itinerary) {
  const labels = { walking: 'Jalan kaki', motor: 'Motor', mobil: 'Mobil', driving: 'Mobil' };
  return labels[itinerary?.travel_mode] || 'Mobil';
}