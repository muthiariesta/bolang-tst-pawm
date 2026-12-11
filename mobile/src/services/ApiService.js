import { ApiError, friendlyMessage } from './errors';
import * as mock from './mockApi';
import { APPLICATION_STATUS_OUT, toAgent, toApplication } from '../data/agents';
import { toOrder, toPaymentBody } from '../utils/agentOrder';

const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '');
const ORCHESTRATOR_URL = (process.env.EXPO_PUBLIC_ORCHESTRATOR_URL || '').replace(/\/+$/, '');
// GET /places/{id} Bandung Xplore publik (tanpa API key), jadi alamatnya aman ditaruh di aplikasi
const XPLORE_URL = (process.env.EXPO_PUBLIC_XPLORE_URL || 'https://bebas.stei.site/api').replace(/\/+$/, '');
export const USE_DUMMY = process.env.EXPO_PUBLIC_USE_DUMMY === 'true';
const TIMEOUT_MS = 12000;

// { a: 1, b: undefined, c: 'x y' } → '?a=1&c=x%20y'
export function buildQuery(params = {}) {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(Array.isArray(v) ? v.join(',') : v)}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

async function request(path, options = {}) {
  const { method = 'GET', body, token, query, base = BASE_URL, signal, service = 'core' } = options;
  if (!base) {
    const code = service === 'orchestrator' ? 'NO_ORCHESTRATOR' : 'NO_BASE_URL';
    throw new ApiError(friendlyMessage(code), { code });
  }

  // Batas waktu + pembatalan dari luar (mis. tombol "Batalkan")
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort('timeout'), TIMEOUT_MS);
  const onAbort = () => controller.abort('cancelled');
  if (signal) signal.addEventListener('abort', onAbort);

  let res;
  try {
    res = await fetch(`${base}${path}${buildQuery(query)}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (e) {
    if (signal?.aborted) throw new ApiError('Dibatalkan', { code: 'CANCELLED' });
    const code = controller.signal.aborted ? 'TIMEOUT' : 'NETWORK';
    throw new ApiError(friendlyMessage(code), { code });
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }

  if (res.status === 204) return null; // berhasil tanpa isi
  let data = null;
  try {
    data = await res.json();
  } catch (e) {
    data = null;
  }
  if (!res.ok) {
    // Bolang API: { error, message }. Kisah & Kalender Budaya: { detail }.
    // 502/503/504/530 tanpa kode galat backend = server/tunnel mati (halaman Cloudflare).
    const serverDown = [502, 503, 504, 530].includes(res.status) && typeof data?.error !== 'string';
    // 404/405 bawaan FastAPI ({"detail":"Not Found"}) tanpa kode = endpoint belum ada di server
    const missingRoute = [404, 405].includes(res.status) && typeof data?.error !== 'string' && /not (found|allowed)/i.test(String(data?.detail || ''));
    const code = serverDown ? 'SERVER_DOWN' : missingRoute ? 'NOT_AVAILABLE' : data?.error || null;
    const fallback = data?.message || data?.detail || `Server error (${res.status})`;
    throw new ApiError(friendlyMessage(code, fallback), { status: res.status, code, details: data });
  }
  return data;
}

// Daftar dari API berbentuk { data: [...], page, total }
function unwrapList(data) {
  if (Array.isArray(data)) return { items: data, total: data.length, page: 1 };
  const items = data?.data ?? data?.items ?? [];
  return { items, total: data?.total ?? items.length, page: data?.page ?? 1 };
}

const orchestrator = (path, options = {}) => request(path, { ...options, base: ORCHESTRATOR_URL, service: 'orchestrator' });

// ---- Layanan ---------------------------------------------------------------
export function health() {
  return USE_DUMMY ? mock.health() : request('/health');
}

// ---- Akun ------------------------------------------------------------------
// POST /auth/login → { token, user? }. Jika user tidak disertakan, AuthContext memanggil /auth/me.
export async function login(email, password) {
  if (USE_DUMMY) return mock.login(email, password);
  const data = await request('/auth/login', { method: 'POST', body: { email: email.trim().toLowerCase(), password } });
  return { token: data.token ?? data.access_token, user: data.user ?? null };
}

export function register(name, email, password) {
  if (USE_DUMMY) return mock.register(name, email, password);
  return request('/auth/register', { method: 'POST', body: { name: name.trim(), email: email.trim().toLowerCase(), password } });
}

export function getMe(token) {
  return USE_DUMMY ? mock.getMe(token) : request('/auth/me', { token });
}

// ---- Katalog Tempat ----------------------------------------------------------
// Katalog sengaja kecil (40–60 tempat), jadi diambil sekaligus lalu difilter di aplikasi.
export async function getPlaces(params = {}) {
  if (USE_DUMMY) return mock.getPlaces(params);
  const data = await request('/places', { query: { limit: 100, page: 1, ...params } });
  return unwrapList(data);
}

export function getPlace(id) {
  return USE_DUMMY ? mock.getPlace(id) : request(`/places/${encodeURIComponent(id)}`);
}

export function createPlace(token, place) {
  return USE_DUMMY ? mock.createPlace(token, place) : request('/places', { method: 'POST', token, body: place });
}

// Admin: ubah data tempat (PATCH /places/{id}). patch hanya berisi field yang diubah; ID tidak bisa diganti.
export function updatePlace(token, id, patch) {
  return USE_DUMMY ? mock.updatePlace(token, id, patch) : request(`/places/${encodeURIComponent(id)}`, { method: 'PATCH', token, body: patch });
}

// Admin: hapus tempat dari Katalog Tempat (DELETE /places/{id}); tempat ikut keluar dari template.
export function deletePlace(token, id) {
  return USE_DUMMY ? mock.deletePlace(token, id) : request(`/places/${encodeURIComponent(id)}`, { method: 'DELETE', token });
}

// ---- Itinerary -----------------------------------------------------------------
// payload: { place_ids, start_point: {lat, lon}, start_date, days, travel_mode, max_hours?, title? }
export function createItinerary(token, payload, { signal } = {}) {
  return USE_DUMMY ? mock.createItinerary(token, payload) : request('/itineraries', { method: 'POST', token, body: payload, signal });
}

export async function getItineraries(token) {
  if (USE_DUMMY) return mock.getItineraries(token);
  return unwrapList(await request('/itineraries', { token })).items;
}

export function getItinerary(token, id) {
  return USE_DUMMY ? mock.getItinerary(token, id) : request(`/itineraries/${encodeURIComponent(id)}`, { token });
}

// Tambah tempat dari Katalog Tempat ke itinerary yang sudah ada (POST /itineraries/{id}/places).
// body: { place_id, after_place_id? } (after_place_id kosong = di akhir). Balasan: itinerary yang dihitung ulang.
export function addPlaceToItinerary(token, id, body) {
  return USE_DUMMY ? mock.addPlaceToItinerary(token, id, body) : request(`/itineraries/${encodeURIComponent(id)}/places`, { method: 'POST', token, body });
}

// Tambah tempat makan dari Bandung Xplore ke itinerary yang sudah ada; balasannya itinerary yang dihitung ulang.
// Lewat layanan integrasi (Orkestrasi Rencana): ia mengambil data tempat makan dari Xplore lalu meneruskannya ke STB.
// meal: { xplore_id, date?, after_place_id?, visit_min? } (date kosong = hari pertama, akhir hari)
export function addMeal(token, id, meal) {
  return USE_DUMMY ? mock.addMeal(token, id, meal) : orchestrator(`/itineraries/${encodeURIComponent(id)}/meals`, { method: 'POST', token, body: meal });
}

// patch: { order?, locked?, status?, agent_id? }
export function updateItinerary(token, id, patch) {
  return USE_DUMMY
    ? mock.updateItinerary(token, id, patch)
    : request(`/itineraries/${encodeURIComponent(id)}`, { method: 'PATCH', token, body: patch });
}

// Catatan: endpoint DELETE belum tercantum di README backend; perlu ditambahkan di backend (balas 204).
export function deleteItinerary(token, id) {
  return USE_DUMMY ? mock.deleteItinerary(token, id) : request(`/itineraries/${encodeURIComponent(id)}`, { method: 'DELETE', token });
}

export function shareItinerary(token, id) {
  return USE_DUMMY ? mock.shareItinerary(token, id) : request(`/itineraries/${encodeURIComponent(id)}/share`, { method: 'POST', token });
}

// ---- Template ------------------------------------------------------------------
export async function getTemplates(params = {}) {
  if (USE_DUMMY) return mock.getTemplates(params);
  return unwrapList(await request('/templates', { query: params })).items;
}

// Admin: hapus template, termasuk yang dibagikan pengguna (DELETE /admin/templates/{id})
export function deleteTemplate(token, id) {
  return USE_DUMMY ? mock.deleteTemplate(token, id) : request(`/admin/templates/${encodeURIComponent(id)}`, { method: 'DELETE', token });
}

// ---- Agen pemandu & transportasi ------------------------------------------------
const call = (mockFn, path, opts) => (USE_DUMMY ? mockFn() : request(path, opts));
const enc = encodeURIComponent;

// Semua agen mitra untuk wisatawan, urut dari tarif per jam termurah. params: { service? }
export async function getAgents(params = {}) {
  const data = await call(() => mock.getAgents(params), '/agents', { query: params });
  return unwrapList(data).items.map(toAgent);
}

export async function getAgent(id) {
  return toAgent(await call(() => mock.getAgent(id), `/agents/${enc(id)}`));
}

// Link WhatsApp berisi pesan siap kirim → { agent_id, message, whatsapp_url }. token opsional.
// body: { itinerary_id?, people? }
export function contactAgent(token, id, body = {}) {
  return call(() => mock.contactAgent(token, id, body), `/agents/${enc(id)}/contact`, { method: 'POST', token, body });
}

// Admin: semua agen termasuk nomor WhatsApp dan jumlah lead (GET /admin/agents)
export async function adminGetAgents(token) {
  const data = await call(() => mock.adminGetAgents(token), '/admin/agents', { token });
  return unwrapList(data).items.map(toAgent);
}

// Admin hanya memoderasi: hapus agen. Ditolak (409 AGENT_HAS_ACTIVE_BOOKINGS) bila masih ada pesanan aktif.
export function deleteAgent(token, id) {
  return call(() => mock.deleteAgent(token, id), `/admin/agents/${enc(id)}`, { method: 'DELETE', token });
}

// Mode Agen: data usaha milik akun ini. Server tidak punya /agent/me, jadi agent_id diambil dari /auth/me
// lalu datanya dari GET /agents/{id} (tanpa WhatsApp; nomor usaha diambil dari pengajuan yang disetujui).
export async function getMyAgent(token) {
  const me = await call(() => mock.getMe(token), '/auth/me', { token });
  if (!me?.agent_id) throw new ApiError(friendlyMessage('NOT_AGENT', 'Akun ini belum terdaftar sebagai agen.'), { status: 403, code: 'NOT_AGENT' });
  const [agent, application] = await Promise.all([getAgent(me.agent_id), getMyAgentApplication(token).catch(() => null)]);
  return { ...agent, whatsapp: agent.whatsapp || (application?.status === 'disetujui' ? application.whatsapp : null) };
}

// ---- Pengajuan jadi agen ----------------------------------------------------------
// body dari toApplicationBody (form Ajukan jadi agen) = isian AgentIn di server
export async function submitAgentApplication(token, body) {
  return toApplication(await call(() => mock.submitAgentApplication(token, body), '/agent-applications', { method: 'POST', token, body }));
}

// Pengajuan terbaru milik akun ini, atau null bila belum pernah mengajukan (server menjawab 404 NOT_FOUND)
export async function getMyAgentApplication(token) {
  try {
    const data = await call(() => mock.getMyAgentApplication(token), '/agent-applications/me', { token });
    return toApplication(data);
  } catch (e) {
    if (e?.status === 404 && e?.code === 'NOT_FOUND') return null;
    throw e;
  }
}

// Admin: pengajuan per status layar (bawaan: menunggu = 'ditinjau' di server)
export async function adminGetApplications(token, { status = 'menunggu' } = {}) {
  const query = status ? { status: APPLICATION_STATUS_OUT[status] || status } : {};
  const data = await call(() => mock.adminGetApplications(token, query), '/admin/agent-applications', { token, query });
  return unwrapList(data).items.map(toApplication);
}

// Setujui → server membuat agen dan menautkannya ke akun pemohon (agent_id di /auth/me)
export async function adminApproveApplication(token, id) {
  const body = { action: 'setujui' };
  return toApplication(await call(() => mock.reviewApplication(token, id, body), `/admin/agent-applications/${enc(id)}`, { method: 'PATCH', token, body }));
}

export async function adminRejectApplication(token, id, reason) {
  const body = { action: 'tolak', reason };
  return toApplication(await call(() => mock.reviewApplication(token, id, body), `/admin/agent-applications/${enc(id)}`, { method: 'PATCH', token, body }));
}

// ---- Pesanan jasa agen (/bookings) ----------------------------------------------------
const BOOKING_KEYS = ['agent_id', 'itinerary_id', 'services', 'people', 'pickup_point', 'pickup_time', 'whatsapp', 'note'];
export async function createOrder(token, body) {
  const clean = Object.fromEntries(BOOKING_KEYS.filter((k) => body[k] != null && body[k] !== '').map((k) => [k, body[k]]));
  return toOrder(await call(() => mock.createBooking(token, clean), '/bookings', { method: 'POST', token, body: clean }));
}

// Pesanan milik wisatawan; params: { itinerary_id? }
export async function getMyOrders(token, params = {}) {
  const data = await call(() => mock.getBookings(token, params), '/bookings', { token, query: params });
  return unwrapList(data).items.map(toOrder);
}

export async function cancelOrder(token, id) {
  const body = { status: 'dibatalkan' };
  return toOrder(await call(() => mock.patchBooking(token, id, body), `/bookings/${enc(id)}`, { method: 'PATCH', token, body }));
}

// Mode Agen. params: { status?: 'menunggu' | 'diterima' | 'riwayat' } (riwayat = selesai, ditolak, dibatalkan)
export async function getAgentOrders(token, params = {}) {
  const data = await call(() => mock.getAgentBookings(token, params), '/agent/bookings', { token, query: params });
  return unwrapList(data).items.map(toOrder);
}

// Server tidak punya GET satu pesanan untuk agen → dicari dari daftar pesanan agen
export async function getAgentOrder(token, id) {
  const all = await getAgentOrders(token);
  const found = all.find((o) => o.id === id);
  if (!found) throw new ApiError(friendlyMessage('NOT_FOUND', 'Pesanan tidak ditemukan.'), { status: 404, code: 'NOT_FOUND' });
  return found;
}

async function agentAct(token, id, body) {
  return toOrder(await call(() => mock.agentActBooking(token, id, body), `/agent/bookings/${enc(id)}`, { method: 'PATCH', token, body }));
}
export const acceptOrder = (token, id) => agentAct(token, id, { action: 'terima' });
export const rejectOrder = (token, id, reason) => agentAct(token, id, { action: 'tolak', reason });
export const completeOrder = (token, id) => agentAct(token, id, { action: 'selesai' });

// patch (bentuk layar): { agreed_price, status: 'belum' | 'dp' | 'lunas', amount_received, note }
export async function updateOrderPayment(token, id, patch) {
  const body = toPaymentBody(patch);
  return toOrder(await call(() => mock.agentBookingPayment(token, id, body), `/agent/bookings/${enc(id)}/payment`, { method: 'PATCH', token, body }));
}

// ---- Rute & cuaca publik -----------------------------------------------------
export function getWeather(lat, lon, date, endDate) {
  if (USE_DUMMY) return mock.getWeather(lat, lon, date, endDate);
  return request('/weather', { query: { lat, lon, date, end_date: endDate } });
}

// Prakiraan harian beberapa hari sekaligus → [{ date, temp_min, temp_max, precipitation_probability, ... }]
export async function getForecast(lat, lon, from, to) {
  const res = await getWeather(lat, lon, from, to);
  if (Array.isArray(res?.days)) return res.days;
  return res ? [res] : [];
}

export function estimateRoute(from, to, mode = 'driving') {
  if (USE_DUMMY) return mock.estimateRoute(from, to, mode);
  return request('/route/estimate', { method: 'POST', body: { from, to, mode } });
}

// ---- Orkestrasi Rencana (di luar STB) ---------------------------------------
// Kontrak usulan, lihat README bagian "Integrasi". Setiap bagian dipanggil terpisah
// agar satu layanan yang mati hanya menyembunyikan bagiannya sendiri.
const listOf = (data) => (Array.isArray(data) ? data : data?.data ?? data?.items ?? []);

// placeId opsional: kisah yang lokasinya dekat tempat itu ikut ditampilkan walaupun kode wilayahnya beda.
export async function getStories(regionCodes = [], placeId) {
  if (USE_DUMMY) return mock.getStories(regionCodes);
  return listOf(await orchestrator('/context/stories', { query: { region_codes: regionCodes, place_id: placeId } }));
}

// regionCode kosong = seluruh Bandung Raya; placeId opsional untuk acara di satu tempat.
export async function getEvents(regionCode, from, to, placeId) {
  if (USE_DUMMY) return mock.getEvents(regionCode, from, to, placeId);
  return listOf(await orchestrator('/context/events', { query: { region_code: regionCode, from, to, place_id: placeId } }));
}

// Detail lengkap satu tempat makan langsung dari Bandung Xplore (GET /places/{id}, publik).
export async function getFoodDetail(id) {
  const xid = String(id ?? '').replace(/^xplore:/, '');
  if (USE_DUMMY) return mock.getFoodDetail(xid);
  if (!/^\d+$/.test(xid)) throw new ApiError(friendlyMessage('NOT_FOUND'), { status: 404, code: 'NOT_FOUND' });
  return request(`/places/${xid}`, { base: XPLORE_URL, service: 'xplore' });
}

// limit: Detail Tempat memakai 5 (bawaan server), Jelajahi 20 supaya chip Kuliner berisi semua kuliner.
export async function getNearbyFood(lat, lon, radiusM = 3000, limit) {
  if (USE_DUMMY) return mock.getNearbyFood(lat, lon);
  return listOf(await orchestrator('/context/food', { query: { lat, lon, radius_m: radiusM, limit } }));
}