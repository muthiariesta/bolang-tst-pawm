// Jelajahi (Figma 23): tempat dan kuliner dalam satu daftar.
import { buildExploreList, interleave, foodStatusLabel, formatClock } from '../src/utils/explore';
import { ALL_FILTER, KULINER_FILTER } from '../src/data/categories';
import { getFoodImageKey } from '../src/data/placeImages';

const places = [
  { id: 'curug-malela', name: 'Curug Malela', category: 'curug', outdoor: true },
  { id: 'tebing-keraton', name: 'Tebing Keraton', category: 'tebing', outdoor: true },
  { id: 'museum-geologi', name: 'Museum Geologi', category: 'museum', outdoor: false },
];
const foods = [
  { id: 21, name: 'Pasar Cihapit', cuisine: 'Makanan berat', distance_m: 811, open_now: true, closes_at: '16:00', halal: true },
  { id: 23, name: 'Jajanan Dipati Ukur', cuisine: 'Jajanan', distance_m: 1413, open_now: true, closes_at: '23:00' },
];
const keys = (list) => list.map((i) => i.key);

describe('buildExploreList', () => {
  test('Semua: tempat dan kuliner berselang-seling, sisa tempat di akhir', () => {
    expect(keys(buildExploreList({ places, foods }))).toEqual([
      'place-curug-malela',
      'food-21',
      'place-tebing-keraton',
      'food-23',
      'place-museum-geologi',
    ]);
  });

  test('chip Kuliner: hanya kuliner', () => {
    const list = buildExploreList({ places, foods, filter: KULINER_FILTER.key });
    expect(list.every((i) => i.kind === 'food')).toBe(true);
    expect(list).toHaveLength(2);
  });

  test('chip kategori tempat: kuliner tidak ikut', () => {
    expect(keys(buildExploreList({ places, foods, filter: 'curug' }))).toEqual(['place-curug-malela']);
  });

  test('filter jenis ruang hanya untuk tempat, kuliner disembunyikan', () => {
    expect(keys(buildExploreList({ places, foods, space: 'indoor' }))).toEqual(['place-museum-geologi']);
  });

  test('pencarian mencakup nama dan jenis masakan kuliner', () => {
    expect(keys(buildExploreList({ places, foods, query: 'jajan' }))).toEqual(['food-23']);
    expect(keys(buildExploreList({ places, foods, query: 'curug' }))).toEqual(['place-curug-malela']);
  });

  test('layanan kuliner mati: daftar tetap berisi tempat saja', () => {
    expect(buildExploreList({ places, foods: [], filter: ALL_FILTER.key })).toHaveLength(3);
  });

  test('key tempat dan kuliner tidak bertabrakan walau id sama', () => {
    const list = interleave([{ id: '21', name: 'x' }], [{ id: 21, name: 'y' }]);
    expect(new Set(keys(list)).size).toBe(2);
  });
});

describe('label kartu kuliner', () => {
  test.each([
    [{ open_now: true, closes_at: '16:00' }, 'Buka s.d. 16.00'],
    [{ open_now: true }, 'Buka'],
    [{ open_now: false, closes_at: '16:00' }, 'Tutup'],
    [{}, null],
  ])('%j → %s', (food, label) => {
    expect(foodStatusLabel(food)).toBe(label);
  });

  test('formatClock', () => {
    expect(formatClock('09:30')).toBe('09.30');
    expect(formatClock('salah')).toBe(null);
  });

  test('foto cadangan menurut jenis masakan', () => {
    expect(getFoodImageKey({ cuisine: 'Jajanan' })).toBe('jajanan');
    expect(getFoodImageKey({ cuisine: 'Kafe' })).toBe('jajanan');
    expect(getFoodImageKey({ cuisine: 'Makanan berat' })).toBe('makananBerat');
    expect(getFoodImageKey({})).toBe('makananBerat');
  });
});
