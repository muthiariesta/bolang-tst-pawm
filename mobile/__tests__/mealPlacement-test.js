import { bestMealSlot, mealRequest, weekdayIndex } from '../src/utils/mealPlacement';

const stop = (id, arrive, depart) => ({ place_snapshot: { id, name: id }, arrival_time: arrive, start_time: arrive, departure_time: depart });
const itinerary = {
  id: 'it1',
  start_date: '2026-12-14',
  days: 2,
  day_start: '08:00',
  max_hours: 10,
  day_plans: [
    { date: '2026-12-14', stops: [stop('a', '08:30', '10:00'), stop('b', '10:30', '11:45'), stop('c', '12:30', '15:00'), stop('d', '15:30', '17:30')] },
    { date: '2026-12-15', stops: [stop('e', '08:30', '11:00'), stop('f', '11:30', '14:00')] },
  ],
};
const lunch = { id: 21, food_type: 'makanan_berat', open_time: '10:00', close_time: '16:00', closed_days: [], avg_visit_minutes: 45 };

test('weekdayIndex memakai 0 = Senin seperti closed_days Bandung Xplore', () => {
  expect(weekdayIndex('2026-12-14')).toBe(0);
  expect(weekdayIndex('2026-12-20')).toBe(6);
});

test('makanan berat diselipkan dekat jam makan siang, bukan di akhir hari setelah tutup', () => {
  expect(bestMealSlot(itinerary, lunch)).toEqual({ date: '2026-12-15', after_place_id: 'e', visit_min: 45 });
  // hari pertama sudah padat sampai 17.30: menyelip di tengah akan mendorong tempat wisata keluar
});

test('hari tutup dilewati dan lama kunjungan dari avg_visit_minutes (batas 20–240)', () => {
  const closedTuesday = { ...lunch, closed_days: [1], avg_visit_minutes: 500 };
  expect(bestMealSlot(itinerary, closedTuesday)).toEqual({ date: '2026-12-14', after_place_id: 'b', visit_min: 240 });
});

test('kuliner malam ditaruh setelah stop terakhir bila masih dalam batas jam harian', () => {
  const night = { id: 25, food_type: 'sentra_kuliner', open_time: '17:00', close_time: '23:59', closed_days: [], avg_visit_minutes: 90 };
  const short = { ...itinerary, max_hours: 12 };
  expect(bestMealSlot(short, night)).toEqual({ date: '2026-12-14', after_place_id: 'd', visit_min: 90 }); // 17.45–19.15, dekat jam buka
  // batas 10 jam (sampai 18.00): makan malam pukul 17.00–18.30 tidak muat di mana pun
  expect(bestMealSlot(itinerary, night)).toBeNull();
});

test('tempat makan yang sudah ada di satu hari membuat hari lain diutamakan', () => {
  const both = { ...itinerary, day_plans: [{ date: '2026-12-14', stops: [stop('a', '08:30', '11:30')] }, { date: '2026-12-15', stops: [stop('e', '08:30', '11:30')] }] };
  expect(bestMealSlot(both, lunch).date).toBe('2026-12-14');
  expect(bestMealSlot(both, lunch, { '2026-12-14': 1 }).date).toBe('2026-12-15');
});

test('mealRequest: pakai slot terbaik, pertahankan data Usulan pengganti, cadangan bergiliran tanpa detail', () => {
  expect(mealRequest({ id: 21 }, itinerary, lunch, 0)).toEqual({ xplore_id: 21, date: '2026-12-15', after_place_id: 'e', visit_min: 45 });
  expect(mealRequest({ id: 'xplore:7', date: '2026-12-14', after_place_id: 'c', visit_min: 30 }, itinerary, null, 0)).toEqual({ xplore_id: 7, date: '2026-12-14', after_place_id: 'c', visit_min: 30 });
  expect(mealRequest({ id: 9 }, itinerary, null, 1)).toEqual({ xplore_id: 9, date: '2026-12-15' });
  const allClosed = { ...lunch, closed_days: [0, 1] };
  expect(mealRequest({ id: 21 }, itinerary, allClosed, 0)).toEqual({ xplore_id: 21, date: '2026-12-14' });
});