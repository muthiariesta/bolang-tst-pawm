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
