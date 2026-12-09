import { buildReorderPayload, indoorAlternatives, itineraryPlaceIds, itineraryPlaceNames, itineraryTitle, legAfterStop, moveItem, rainWarning, reasonLabel, replacePlaceIds, statusOf, estimatePlan, fillStatus } from '../src/utils/itinerary';
import { validateItinerary } from '../src/utils/validators';

const stop = (id, name, extra = {}) => ({ place_snapshot: { id, name }, arrival_time: '08:00', visit_min: 60, locked: false, ...extra });

const itinerary = {
  id: 'it1',
  status: 'draft',
  needs_refresh: false,
  days: 1,
  start_date: '2026-11-28',
  day_plans: [
    {
      date: '2026-11-28',
      stops: [stop('museum-geologi', 'Museum Geologi'), stop('curug-dago', 'Curug Dago', { locked: true })],
      legs: [
        { from: 'start', to: 'museum-geologi', distance_m: 3679, duration_s: 441 },
        { from: 'museum-geologi', to: 'curug-dago', distance_m: 4200, duration_s: 600 },
      ],
      warnings: [{ code: 'RAIN_RISK', place_id: 'curug-dago', alternatives: [{ place_id: 'gedung-sate', name: 'Gedung Sate', distance_km: 4 }] }],
    },
  ],
  unscheduled: [{ place_id: 'kawah-putih', reason: 'DAY_LIMIT_EXCEEDED' }],
};

describe('itinerary utils', () => {
  test('judul dibuat dari nama stop', () => {
    expect(itineraryTitle(itinerary)).toBe('Museum Geologi & Curug Dago');
    expect(itineraryTitle({ ...itinerary, title: 'Alam & Budaya Lembang' })).toBe('Alam & Budaya Lembang');
  });
  test('leg ke stop berikutnya = leg yang berangkat dari stop tersebut', () => {
    const dp = itinerary.day_plans[0];
    expect(legAfterStop(dp, 0).to).toBe('curug-dago');
    expect(legAfterStop(dp, 1)).toBeNull();
  });
  test('moveItem tidak mengubah array asli', () => {
    const list = ['a', 'b', 'c'];
    expect(moveItem(list, 0, 2)).toEqual(['b', 'c', 'a']);
    expect(list).toEqual(['a', 'b', 'c']);
    expect(moveItem(list, 0, -1)).toBe(list);
  });
  test('payload PATCH berisi urutan & stop terkunci', () => {
    expect(buildReorderPayload([itinerary.day_plans[0].stops])).toEqual({ order: ['museum-geologi', 'curug-dago'], locked: ['curug-dago'] });
  });
  test('ganti stop RAIN_RISK menyimpan tempat lain & tidak terjadwal', () => {
    expect(replacePlaceIds(itinerary, 'curug-dago', 'gedung-sate')).toEqual(['museum-geologi', 'gedung-sate', 'kawah-putih']);
  });
  test('status & peringatan', () => {
    expect(statusOf(itinerary)).toBe('draft');
    expect(statusOf({ ...itinerary, needs_refresh: true })).toBe('refresh');
    expect(rainWarning(itinerary.day_plans[0]).place_id).toBe('curug-dago');
    expect(reasonLabel('DAY_LIMIT_EXCEEDED')).toMatch(/batas jam/);
  });
});

describe('perkiraan isi batas jam per hari', () => {
  const start = { lat: -6.9218, lon: 107.6071 };
  const gedungSate = { id: 'gedung-sate', lat: -6.9025, lon: 107.6188, default_visit_min: 60 };
  const museum = { id: 'museum-geologi', lat: -6.9006, lon: 107.6216, default_visit_min: 90 };

  test('total = kunjungan + perjalanan', () => {
    const e = estimatePlan([gedungSate, museum], start, 'driving');
    expect(e.visitMin).toBe(150);
    expect(e.travelMin > 0 && e.travelMin < 20).toBe(true);
    expect(e.totalMin).toBe(e.visitMin + e.travelMin);
  });
  test('status kurang / pas / lebih', () => {
    expect(fillStatus({ totalMin: 120, days: 1, maxHours: 6 }).status).toBe('kurang');
    expect(fillStatus({ totalMin: 350, days: 1, maxHours: 6 }).status).toBe('pas');
    expect(fillStatus({ totalMin: 500, days: 1, maxHours: 6 }).status).toBe('lebih');
    expect(fillStatus({ totalMin: 700, days: 2, maxHours: 6 }).status).toBe('pas');
  });
  test('validasi: minimal 3 jam dan tempat harus cukup mengisi', () => {
    const base = { placeIds: ['a'], startPoint: start, startDate: '2026-11-23', days: 1, today: '2026-11-22' };
    expect(validateItinerary({ ...base, maxHours: 2 }).maxHours).toBeTruthy();
    expect(validateItinerary({ ...base, maxHours: 3, fill: { status: 'kurang', perDayMin: 90 } }).maxHours).toBeTruthy();
    expect(validateItinerary({ ...base, maxHours: 3, fill: { status: 'pas', perDayMin: 175 } }).maxHours).toBe(undefined);
  });
});

test('usulan pengganti: hanya ruang tertutup di katalog, radius 10 km, belum di itinerary', () => {
  const origin = { lat: -6.8325, lon: 107.6056 }; // Lembang
  const places = [
    { id: 'dekat', name: 'Museum Dekat', lat: -6.84, lon: 107.61, outdoor: false },
    { id: 'unggulan', name: 'Galeri Unggulan', lat: -6.86, lon: 107.6, outdoor: false, promoted: true },
    { id: 'jauh', name: 'Mal Jauh', lat: -6.95, lon: 107.65, outdoor: false }, // > 10 km
    { id: 'terbuka', name: 'Taman', lat: -6.833, lon: 107.606, outdoor: true },
    { id: 'sudah', name: 'Sudah Dipakai', lat: -6.833, lon: 107.606, outdoor: false },
    { id: 'tanpa-koordinat', name: 'Tanpa Koordinat', outdoor: false },
    { id: 'tanpa-nama', lat: -6.833, lon: 107.606, outdoor: false },
  ];
  const alts = indoorAlternatives(origin, places, ['sudah']);
  expect(alts.map((a) => a.place_id)).toEqual(['unggulan', 'dekat']);
  expect(alts.every((a) => a.distance_km <= 10)).toBe(true);
  expect(indoorAlternatives(null, places)).toEqual([]);
});

test('ganti stop: stop kuliner Xplore tidak ikut ke place_ids (backend menolak PLACE_NOT_FOUND)', () => {
  const it = {
    day_plans: [{ stops: [stop('curug-dago', 'Curug Dago'), { place_snapshot: { id: 'xplore:21', name: 'Pasar Cihapit', source: 'bandung-xplore' } }, stop('museum-geologi', 'Museum Geologi')] }],
    unscheduled: [],
  };
  expect(replacePlaceIds(it, 'curug-dago', 'pasar-baru')).toEqual(['pasar-baru', 'museum-geologi']);
  // bila server mengirim order (hanya tempat katalog), itu yang dipakai
  expect(replacePlaceIds({ ...it, order: ['museum-geologi', 'curug-dago'] }, 'curug-dago', 'pasar-baru')).toEqual(['museum-geologi', 'pasar-baru']);
});

test('usulan pengganti tidak memuat tempat yang sudah ada di itinerary (ID atau nama)', () => {
  const it = {
    order: ['curug-dago'],
    day_plans: [{ stops: [stop('curug-dago', 'Curug Dago'), stop('pvj', 'Paris Van Java')] }],
    unscheduled: [{ place_id: 'museum-geologi', name: 'Museum Geologi' }],
  };
  expect(itineraryPlaceIds(it).sort()).toEqual(['curug-dago', 'museum-geologi', 'pvj']);
  const places = [
    { id: 'pvj', name: 'Paris Van Java', lat: -6.89, lon: 107.6, outdoor: false },
    { id: 'museum-geologi', name: 'Museum Geologi', lat: -6.9, lon: 107.62, outdoor: false },
    { id: 'pvj-2', name: 'paris van java ', lat: -6.89, lon: 107.6, outdoor: false }, // nama sama, ID beda
    { id: 'bip', name: 'Bandung Indah Plaza', lat: -6.908, lon: 107.611, outdoor: false },
  ];
  const alts = indoorAlternatives({ lat: -6.9, lon: 107.61 }, places, itineraryPlaceIds(it), { excludeNames: itineraryPlaceNames(it) });
  expect(alts.map((a) => a.place_id)).toEqual(['bip']);
});
