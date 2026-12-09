// HTML peta interaktif (Leaflet + tile OpenStreetMap) untuk ditampilkan di dalam WebView.
// Bisa digeser, dicubit untuk zoom, dan punya tombol +/- bawaan Leaflet.
// Dari aplikasi, peta dikendalikan lewat window.bolang.locate(lat, lon) (tombol "posisi saya").
// Ketukan pada peta (bukan seret/zoom) dikirim ke aplikasi sebagai pesan {"type":"tap"}.
import { OSM_ATTRIBUTION, tileUrl } from '../services/OsmService';
import { COLORS } from '../theme/colors';

const LEAFLET = 'https://unpkg.com/leaflet@1.9.4/dist';

const valid = (p) => p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon));

// data → objek polos yang aman di-JSON-kan ke dalam halaman
export function mapPayload({ markers = [], line = [], dashed = false, user = null, zoomControl = true }) {
  return {
    tiles: tileUrl('{z}', '{x}', '{y}'),
    attribution: OSM_ATTRIBUTION,
    markers: markers.filter(valid).map((m) => ({
      lat: Number(m.lat),
      lon: Number(m.lon),
      label: m.label != null ? String(m.label) : '',
      color: m.color || COLORS.primary,
      pin: Boolean(m.pin),
    })),
    line: line.filter(valid).map((p) => [Number(p.lat), Number(p.lon)]),
    dashed,
    user: valid(user) ? [Number(user.lat), Number(user.lon)] : null,
    zoomControl,
    primary: COLORS.primary,
    info: COLORS.info,
  };
}

export function buildMapHtml(options) {
  const data = JSON.stringify(mapPayload(options)).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<link rel="stylesheet" href="${LEAFLET}/leaflet.css">
<style>
  html, body, #map { margin: 0; padding: 0; height: 100%; width: 100%; background: #E8F3EC; }
  .leaflet-control-attribution { font-size: 10px; }
  .leaflet-bar a { width: 34px; height: 34px; line-height: 34px; font-size: 20px; }
  .num { width: 28px; height: 28px; border-radius: 50%; border: 2.5px solid #fff; color: #fff;
         font: 700 13px/23px sans-serif; text-align: center; box-shadow: 0 1px 4px rgba(0,0,0,.3); }
  .me { width: 16px; height: 16px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 0 0 6px rgba(52,120,206,.25); }
  #err { display: none; position: absolute; inset: 0; align-items: center; justify-content: center;
         font: 14px sans-serif; color: #5b6b63; text-align: center; padding: 16px; }
</style>
</head><body>
<div id="map"></div><div id="err">Peta tidak dapat dimuat. Periksa koneksi internet.</div>
<script src="${LEAFLET}/leaflet.js"></script>
<script>
(function () {
  var D = ${data};
  function post(msg) { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg)); }
  if (!window.L) { document.getElementById('err').style.display = 'flex'; post({ type: 'error' }); return; }
  var map = L.map('map', { zoomControl: D.zoomControl, attributionControl: true, tap: true });
  L.tileLayer(D.tiles, { maxZoom: 19, attribution: D.attribution }).addTo(map);
  var pts = [];
  if (D.line.length > 1) {
    L.polyline(D.line, { color: '#fff', weight: 7, opacity: 0.9 }).addTo(map);
    L.polyline(D.line, { color: D.primary, weight: 4, dashArray: D.dashed ? '2 8' : null, lineCap: 'round' }).addTo(map);
    pts = pts.concat(D.line);
  }
  D.markers.forEach(function (m) {
    var icon = m.pin
      ? L.divIcon({ className: '', iconSize: [32, 42], iconAnchor: [16, 42],
          html: '<svg width="32" height="42" viewBox="-16 -42 32 42"><path d="M0 0 C-3 -8 -15 -15 -15 -27 A15 15 0 1 1 15 -27 C15 -15 3 -8 0 0 Z" fill="' + m.color + '" stroke="#fff" stroke-width="2.5"/><circle cx="0" cy="-27" r="6" fill="#fff"/></svg>' })
      : L.divIcon({ className: '', iconSize: [28, 28], iconAnchor: [14, 14],
          html: '<div class="num" style="background:' + m.color + '">' + m.label + '</div>' });
    L.marker([m.lat, m.lon], { icon: icon, keyboard: false }).addTo(map);
    pts.push([m.lat, m.lon]);
  });
  var me = null;
  function showMe(lat, lon) {
    var icon = L.divIcon({ className: '', iconSize: [16, 16], iconAnchor: [8, 8], html: '<div class="me" style="background:' + D.info + '"></div>' });
    if (me) me.setLatLng([lat, lon]); else me = L.marker([lat, lon], { icon: icon, keyboard: false, zIndexOffset: 1000 }).addTo(map);
  }
  if (D.user) { showMe(D.user[0], D.user[1]); }
  if (pts.length > 1) map.fitBounds(pts, { padding: [36, 36], maxZoom: 16 });
  else if (pts.length === 1) map.setView(pts[0], 15);
  else map.setView([-6.9175, 107.6191], 12);
  map.on('click', function () { post({ type: 'tap' }); });
  window.bolang = {
    locate: function (lat, lon) { showMe(lat, lon); map.flyTo([lat, lon], Math.max(map.getZoom(), 15), { duration: 0.6 }); },
  };
  post({ type: 'ready' });
})();
</script>
</body></html>`;
}
