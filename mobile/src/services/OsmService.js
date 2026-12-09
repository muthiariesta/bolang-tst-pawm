// Layanan terbuka berbasis OpenStreetMap yang dipanggil langsung dari aplikasi:
//   • Tile peta      → OpenStreetMap gaya Humanitarian (server komunitas OSM France, tanpa API key,
//                      gambar 256 px, dipakai komponen OsmMap).
//                      tile.openstreetmap.org tidak dipakai: server itu memblokir aplikasi seluler
//                      ("Access blocked"). CARTO juga tidak dipakai: sejak 25 Sep 2026 wajib API key.
//                      Bisa diganti lewat EXPO_PUBLIC_OSM_TILE_URL di mobile/.env; bila memakai CARTO,
//                      isi juga EXPO_PUBLIC_CARTO_API_KEY (ditambahkan otomatis sebagai ?key=).
//   • Rute jalan     → OSRM (router.project-osrm.org) untuk garis rute di peta
//   • Pencarian lokasi → Nominatim (nominatim.openstreetmap.org) untuk titik awal
// Semua URL bisa diganti lewat .env (mis. server sendiri) tanpa mengubah kode.
// Kebijakan OSM: wajib mengirim User-Agent yang jelas, maksimal ±1 permintaan/detik ke Nominatim,
// dan menampilkan atribusi "© OpenStreetMap contributors" (+ "© CARTO" untuk tile CARTO) di peta.
import { BANDUNG_RAYA, isInBandungRaya } from '../utils/geo';

export const OSM_TILE_URL = process.env.EXPO_PUBLIC_OSM_TILE_URL || 'https://a.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png';
const OSRM_URL = (process.env.EXPO_PUBLIC_OSRM_URL || 'https://router.project-osrm.org').replace(/\/+$/, '');
const NOMINATIM_URL = (process.env.EXPO_PUBLIC_NOMINATIM_URL || 'https://nominatim.openstreetmap.org').replace(/\/+$/, '');

export const OSM_HEADERS = { 'User-Agent': 'Bolang/1.0 (II3140 ITB student project; id.ac.itb.s18224065.bolang)' };
const TIMEOUT_MS = 8000;

const CARTO_API_KEY = process.env.EXPO_PUBLIC_CARTO_API_KEY || '';

// URL satu tile; untuk CARTO otomatis ditambah ?key=... bila EXPO_PUBLIC_CARTO_API_KEY diisi
export function tileUrl(z, x, y, key = CARTO_API_KEY) {
  const url = OSM_TILE_URL.replace('{z}', z).replace('{x}', x).replace('{y}', y);
  if (!key || !url.includes('cartocdn') || /[?&]key=/.test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}key=${encodeURIComponent(key)}`;
}

async function getJson(url, signal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener?.('abort', onAbort);
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json', ...OSM_HEADERS }, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.('abort', onAbort);
  }
}

// Garis rute mengikuti jalan untuk urutan titik [{lat, lon}, ...] → [{lat, lon}, ...].
// mode 'walking' memakai profil foot; server demo OSRM mungkin tetap memakai rute mobil.
export async function getRouteGeometry(points, mode = 'driving', signal) {
  const pts = points.filter((p) => p && p.lat != null && p.lon != null);
  if (pts.length < 2) return [];
  const profile = mode === 'walking' ? 'foot' : 'driving';
  const coords = pts.map((p) => `${Number(p.lon).toFixed(6)},${Number(p.lat).toFixed(6)}`).join(';');
  const data = await getJson(`${OSRM_URL}/route/v1/${profile}/${coords}?overview=full&geometries=geojson`, signal);
  const line = data?.routes?.[0]?.geometry?.coordinates;
  if (data?.code !== 'Ok' || !Array.isArray(line)) throw new Error(data?.code || 'NO_ROUTE');
  return line.map(([lon, lat]) => ({ lat, lon }));
}

// Cari lokasi di Bandung Raya → [{ key, label, subtitle, lat, lon, source: 'osm' }]
export async function searchLocation(query, signal) {
  const q = String(query || '').trim();
  if (q.length < 3) return [];
  const { minLon, maxLat, maxLon, minLat } = BANDUNG_RAYA;
  const params = [
    `q=${encodeURIComponent(q)}`,
    'format=jsonv2',
    'limit=6',
    'countrycodes=id',
    'accept-language=id',
    `viewbox=${minLon},${maxLat},${maxLon},${minLat}`,
    'bounded=1',
  ].join('&');
  const data = await getJson(`${NOMINATIM_URL}/search?${params}`, signal);
  return (Array.isArray(data) ? data : [])
    .map((r) => {
      const [label, ...rest] = String(r.display_name || '').split(', ');
      return { key: `osm-${r.osm_type}-${r.osm_id}`, label: r.name || label, subtitle: rest.slice(0, 3).join(', '), lat: Number(r.lat), lon: Number(r.lon), source: 'osm' };
    })
    .filter((r) => isInBandungRaya(r.lat, r.lon));
}
