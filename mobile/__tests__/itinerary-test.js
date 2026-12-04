import { buildReorderPayload, itineraryTitle, legAfterStop, moveItem, rainWarning, reasonLabel, replacePlaceIds, statusOf, estimatePlan, fillStatus } from '../src/utils/itinerary';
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
