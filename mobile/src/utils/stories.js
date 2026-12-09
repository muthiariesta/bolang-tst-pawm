// Kisah budaya yang sesuai dengan tempat (Detail Tempat).
// API Kisah & Kalender Budaya menyimpan titik lokasi per kisah (lat/lon), jadi kisah diurutkan
// dari yang paling dekat dengan tempat. Kisah tanpa koordinat (hanya kode wilayah) menyusul di akhir.
import { haversineKm } from './geo';

export const NEAR_KM = 5; // "dekat tempat ini"

export function rankStoriesForPlace(stories = [], place) {
  const hasPlace = place && place.lat != null && place.lon != null;
  return stories
    .map((s) => {
      const km = hasPlace && s.lat != null && s.lon != null ? haversineKm({ lat: Number(place.lat), lon: Number(place.lon) }, { lat: Number(s.lat), lon: Number(s.lon) }) : null;
      return { ...s, distance_km: km, near: km != null && km <= NEAR_KM };
    })
    .sort((a, b) => (a.distance_km ?? Infinity) - (b.distance_km ?? Infinity));
}

// Tempat katalog yang terkait dengan satu kisah (untuk tombol "Lihat tempat" di pop-up kisah).
// API kisah tidak mengirim place_id, jadi dicari dari:
//   1. nama tempat yang disebut di judul kisah (mis. "Legenda Curug Malela" → Curug Malela), nama terpanjang dulu
//   2. bila tidak ada, tempat katalog terdekat dari titik kisah, paling jauh maxKm
export const STORY_PLACE_KM = 2;
const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function findStoryPlace(story, places = [], maxKm = STORY_PLACE_KM) {
  if (!story) return null;
  const title = ` ${norm(story.title)} `;
  const byName = [...places]
    .filter((p) => norm(p.name).length > 3 && title.includes(` ${norm(p.name)} `))
    .sort((a, b) => norm(b.name).length - norm(a.name).length)[0];
  if (byName) return byName;
  if (story.lat == null || story.lon == null) return null;
  const point = { lat: Number(story.lat), lon: Number(story.lon) };
  let best = null;
  places.forEach((p) => {
    if (p.lat == null || p.lon == null) return;
    const km = haversineKm(point, { lat: Number(p.lat), lon: Number(p.lon) });
    if (km <= maxKm && (!best || km < best.km)) best = { place: p, km };
  });
  return best ? best.place : null;
}
