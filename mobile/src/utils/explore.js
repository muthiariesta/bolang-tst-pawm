// Daftar Jelajahi (Figma 23): tempat dari Katalog Tempat dan kuliner dari Xplor Bandung
// tampil dalam SATU daftar kartu foto, tanpa seksi terpisah.
//   Semua    → tempat dan kuliner berselang-seling (tempat, kuliner, tempat, kuliner, …),
//              sisa tempat menyusul setelah kuliner habis.
//   Kuliner  → hanya kuliner.
//   Kategori → hanya tempat berkategori itu.
// Filter jenis ruang (ruang terbuka / dalam ruangan) hanya berlaku untuk tempat,
// jadi kuliner disembunyikan saat filter itu aktif.
import { ALL_FILTER, KULINER_FILTER } from '../data/categories';

const norm = (s) => String(s || '').toLowerCase();

function matchPlace(p, q) {
  return !q || norm(p.name).includes(q) || norm(p.region_name).includes(q);
}

function matchFood(f, q) {
  return !q || norm(f.name).includes(q) || norm(f.cuisine).includes(q);
}

export const placeItem = (place) => ({ key: `place-${place.id}`, kind: 'place', data: place });
export const foodItem = (food) => ({ key: `food-${food.id ?? food.name}`, kind: 'food', data: food });

// Selang-seling: satu tempat, lalu satu kuliner.
export function interleave(places = [], foods = []) {
  const out = [];
  const n = Math.max(places.length, foods.length);
  for (let i = 0; i < n; i += 1) {
    if (i < places.length) out.push(placeItem(places[i]));
    if (i < foods.length) out.push(foodItem(foods[i]));
  }
  return out;
}

export function buildExploreList({ places = [], foods = [], filter = ALL_FILTER.key, space = 'semua', query = '' }) {
  const q = norm(query).trim();
  const bySpace = (p) => space === 'semua' || (space === 'outdoor' ? p.outdoor : !p.outdoor);

  if (filter === KULINER_FILTER.key) {
    // kuliner tidak punya data indoor/outdoor → kosong saat filter Indoor/Outdoor aktif
    return space === 'semua' ? foods.filter((f) => matchFood(f, q)).map(foodItem) : [];
  }

  const shownPlaces = places.filter((p) => (filter === ALL_FILTER.key || p.category === filter) && bySpace(p) && matchPlace(p, q));
  const showFood = filter === ALL_FILTER.key && space === 'semua';
  const shownFoods = showFood ? foods.filter((f) => matchFood(f, q)) : [];
  return interleave(shownPlaces, shownFoods);
}

// "16:00" → "16.00" (format jam Indonesia)
export function formatClock(hhmm) {
  if (!hhmm || !/^\d{1,2}:\d{2}/.test(hhmm)) return null;
  return hhmm.slice(0, 5).replace(':', '.');
}

// Baris kecil di kartu kuliner: jarak · status buka. Contoh: "811 m · Buka s.d. 16.00"
export function foodStatusLabel(food) {
  if (food?.open_now === false) return 'Tutup';
  const until = formatClock(food?.closes_at);
  if (food?.open_now === true) return until ? `Buka s.d. ${until}` : 'Buka';
  return until ? `Tutup pukul ${until}` : null;
}
