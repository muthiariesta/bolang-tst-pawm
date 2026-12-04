// Matematika peta "slippy map" (Web Mercator, tile 256 px) yang dipakai tile OpenStreetMap.
// Fungsi murni → mudah diuji tanpa perangkat.
export const TILE_SIZE = 256;

// Koordinat → piksel dunia pada zoom z
export function lonLatToPixel(lon, lat, z) {
  const scale = TILE_SIZE * 2 ** z;
  const sin = Math.min(Math.max(Math.sin((lat * Math.PI) / 180), -0.9999), 0.9999);
  return {
    x: ((lon + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

// Zoom terbesar (paling dekat) yang masih memuat semua titik dalam kotak w × h dengan margin.
export function fitZoom(points, width, height, { padding = 36, minZoom = 9, maxZoom = 16 } = {}) {
  if (!points.length || !width || !height) return maxZoom;
  if (points.length === 1) return Math.min(maxZoom, 15);
  for (let z = maxZoom; z >= minZoom; z -= 1) {
    const px = points.map((p) => lonLatToPixel(p.lon, p.lat, z));
    const spanX = Math.max(...px.map((p) => p.x)) - Math.min(...px.map((p) => p.x));
    const spanY = Math.max(...px.map((p) => p.y)) - Math.min(...px.map((p) => p.y));
    if (spanX <= width - padding * 2 && spanY <= height - padding * 2) return z;
  }
  return minZoom;
}

// Tata letak peta: zoom, posisi kiri-atas (piksel dunia), daftar tile yang perlu digambar,
// dan fungsi project(lat, lon) → posisi di layar.
export function buildViewport(points, width, height, options) {
  const z = fitZoom(points, width, height, options);
  const px = points.map((p) => lonLatToPixel(p.lon, p.lat, z));
  const cx = (Math.min(...px.map((p) => p.x)) + Math.max(...px.map((p) => p.x))) / 2;
  const cy = (Math.min(...px.map((p) => p.y)) + Math.max(...px.map((p) => p.y))) / 2;
  const left = cx - width / 2;
  const top = cy - height / 2;
  const max = 2 ** z;

  const tiles = [];
  for (let tx = Math.floor(left / TILE_SIZE); tx <= Math.floor((left + width) / TILE_SIZE); tx += 1) {
    for (let ty = Math.floor(top / TILE_SIZE); ty <= Math.floor((top + height) / TILE_SIZE); ty += 1) {
      if (ty < 0 || ty >= max) continue;
      const wrappedX = ((tx % max) + max) % max;
      tiles.push({ key: `${z}/${tx}/${ty}`, z, x: wrappedX, y: ty, left: tx * TILE_SIZE - left, top: ty * TILE_SIZE - top });
    }
  }

  const project = (lat, lon) => {
    const p = lonLatToPixel(lon, lat, z);
    return { x: p.x - left, y: p.y - top };
  };
  return { z, tiles, project };
}
