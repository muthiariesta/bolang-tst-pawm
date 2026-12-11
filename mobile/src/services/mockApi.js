import { DUMMY_PLACES, DUMMY_TEMPLATES, DUMMY_STORIES, DUMMY_EVENTS, DUMMY_FOOD, DUMMY_FOOD_DETAILS, DUMMY_AGENTS, DUMMY_APPLICATIONS, DUMMY_EXTRA_USERS, DUMMY_USER, DUMMY_PASSWORD } from '../data/dummy';
import { RULES } from '../data/constants';
import { addDays, toISODate, diffDays } from '../utils/format';
import { getHoursForDate, toMinutes } from '../utils/openingHours';
import { haversineKm } from '../utils/geo';
import { dayHoursFromItinerary } from '../utils/agentOrder';
import { ApiError, friendlyMessage } from './errors';

const DELAY = 450;
const wait = (ms = DELAY) => new Promise((r) => setTimeout(r, ms));
const fail = (status, code) => {
  throw new ApiError(friendlyMessage(code), { status, code });
};

const store = {
  places: [...DUMMY_PLACES],
  templates: [...DUMMY_TEMPLATES],
  agents: DUMMY_AGENTS.map((a) => ({ ...a })),
  itineraries: [],
  orders: [],
  applications: DUMMY_APPLICATIONS.map((a) => ({ ...a })),
  users: [{ ...DUMMY_USER, agent_id: null, password: DUMMY_PASSWORD }, ...DUMMY_EXTRA_USERS.map((u) => ({ ...u, password: DUMMY_PASSWORD }))],
  seq: 1,
};

const tokenOf = (user) => `dummy.${user.id}`;
function userFromToken(token) {
  const user = store.users.find((u) => tokenOf(u) === token);
  if (!user) fail(401, 'UNAUTHORIZED');
  const { password, ...safe } = user;
  return safe;
}

// ---- penjadwalan sederhana -------------------------------------------------
const pad = (n) => String(n).padStart(2, '0');
const hhmm = (min) => `${pad(Math.floor(min / 60))}:${pad(Math.round(min % 60))}`;

function travel(a, b, mode) {
  const km = haversineKm(a, b) * 1.3; // garis lurus × 1,3 (sama dengan fallback backend)
  const speed = mode === 'walking' ? 4.5 : 30;
  return { distance_m: Math.round(km * 1000), duration_s: Math.round((km / speed) * 3600) };
}

function weatherFor(date) {
  // Hash sederhana dari tanggal → peluang hujan yang bervariasi tapi tetap sama untuk tanggal yang sama
  let seed = 2166136261;
  for (const ch of date) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619) >>> 0;
  const prob = seed % 100;
  return {
    date,
    precipitation_probability: prob,
    precipitation_mm: Math.round(prob / 7),
    temp_min: 18 + (seed % 3),
    temp_max: 24 + (Math.abs(seed) % 5),
    weather_code: prob >= 70 ? 63 : prob >= 40 ? 3 : 1,
    fetched_at: new Date().toISOString(),
    source: 'open-meteo',
  };
}

function snapshot(p) {
  return { id: p.id, name: p.name, category: p.category, lat: p.lat, lon: p.lon, outdoor: p.outdoor, region_code: p.region_code };
}

function schedule({ place_ids, start_point, start_date, days, travel_mode = 'driving', max_hours = RULES.defaultMaxHours }, { order, locked = [], visitMin = {} } = {}) {
  const ids = order && order.length ? order : place_ids;
  const pool = ids.map((id) => store.places.find((p) => p.id === id)).filter(Boolean);
  const keepOrder = Boolean(order && order.length);
  const remaining = [...pool];
  const day_plans = [];
  const tried = {};

  for (let d = 0; d < days; d += 1) {
    const date = addDays(start_date, d);
    const dayStart = 8 * 60;
    const dayEnd = dayStart + max_hours * 60;
    let t = dayStart;
    let here = { id: 'start', ...start_point };
    const stops = [];
    const legs = [];
    let progressed = true;
    while (progressed && remaining.length) {
      progressed = false;
      const candidates = keepOrder
        ? remaining
        : [...remaining].sort((a, b) => haversineKm(here, a) - haversineKm(here, b));
      for (const place of candidates) {
        tried[place.id] = tried[place.id] || { closed: 0, hours: 0, limit: 0 };
        const hours = getHoursForDate(place.opening_hours, date);
        if (!hours) { tried[place.id].closed += 1; if (keepOrder) break; continue; }
        const leg = travel(here, place, travel_mode);
        const arrival = t + leg.duration_s / 60;
        const start = Math.max(arrival, toMinutes(hours.open));
        const visit = visitMin[place.id] || place.default_visit_min;
        const end = start + visit;
        if (end > toMinutes(hours.close)) { tried[place.id].hours += 1; if (keepOrder) break; continue; }
        if (end > dayEnd) { tried[place.id].limit += 1; if (keepOrder) break; continue; }
        legs.push({ from: here.id, to: place.id, ...leg, source: 'estimate' });
        stops.push({
          place_snapshot: snapshot(place),
          arrival_time: hhmm(arrival),
          start_time: hhmm(start),
          departure_time: hhmm(end),
          wait_min: Math.max(0, Math.round(start - arrival)),
          visit_min: visit,
          locked: locked.includes(place.id),
        });
        remaining.splice(remaining.indexOf(place), 1);
        here = place;
        t = end;
        progressed = true;
        break;
      }
    }
    const weather = weatherFor(date);
    const warnings = [];
    const outdoorStop = stops.find((s) => s.place_snapshot.outdoor);
    if (weather.precipitation_probability >= RULES.rainThreshold && outdoorStop) {
      const usedIds = new Set(ids);
      const origin = outdoorStop.place_snapshot;
      const alternatives = store.places
        .filter((p) => !p.outdoor && !usedIds.has(p.id))
        .map((p) => ({ place_id: p.id, name: p.name, distance_km: Number(haversineKm(origin, p).toFixed(1)) }))
        .filter((a) => a.distance_km <= RULES.alternativeRadiusKm)
        .sort((a, b) => a.distance_km - b.distance_km)
        .slice(0, 3);
      warnings.push({
        code: 'RAIN_RISK',
        place_id: origin.id,
        message: `Peluang hujan ${weather.precipitation_probability}% di tempat ruang terbuka.`,
        alternatives,
      });
    }
    day_plans.push({ date, weather, stops, legs, warnings });
  }

  const unscheduled = remaining.map((p) => {
    const tr = tried[p.id] || { closed: 0, hours: 0, limit: 0 };
    let reason = 'DAY_LIMIT_EXCEEDED';
    if (tr.closed >= days) reason = 'CLOSED_ON_DAY';
    else if (tr.hours > tr.limit) reason = 'OUTSIDE_OPENING_HOURS';
    return { place_id: p.id, name: p.name, place_snapshot: snapshot(p), reason };
  });
  return { day_plans, unscheduled };
}

function makeItinerary(payload, owner) {
  const id = `it${String(store.seq++).padStart(4, '0')}`;
  return {
    id,
    owner_id: owner.id,
    title: payload.title || null,
    status: 'draft',
    start_date: payload.start_date,
    days: payload.days,
    travel_mode: payload.travel_mode,
    start_point: payload.start_point,
    max_hours: payload.max_hours || RULES.defaultMaxHours,
    place_ids: payload.place_ids,
    agent_id: payload.agent_id || null,
    needs_refresh: false,
    ...schedule(payload),
  };
}

let seeded = false;
function seed() {
  if (seeded) return;
  seeded = true;
  const owner = store.users[0];
  const today = toISODate();
  const base = { start_point: { lat: -6.9218, lon: 107.6071 }, travel_mode: 'driving' };
  const a = makeItinerary({ ...base, title: 'Alam & Budaya Lembang', start_date: addDays(today, 7), days: 2, place_ids: ['curug-malela', 'gua-pawon', 'tebing-keraton', 'observatorium-bosscha', 'kawah-putih'] }, owner);
  const b = makeItinerary({ ...base, title: 'Akhir pekan Ciwidey', start_date: addDays(today, 14), days: 2, place_ids: ['kawah-putih', 'situ-patenggang', 'curug-dago', 'museum-geologi'] }, owner);
  b.status = 'selesai';
  const c = makeItinerary({ ...base, title: 'Susur gua & tebing', start_date: addDays(today, 3), days: 1, place_ids: ['gua-pawon', 'tebing-keraton', 'curug-dago'] }, owner);
  c.needs_refresh = true;
  store.itineraries.push(a, b, c);
  seedOrders();
}

// ---- endpoint tiruan --------------------------------------------------------
export async function health() {
  await wait(150);
  return { status: 'ok', service: 'bolang', version: '1.1.0 (dummy)' };
}

export async function login(email, password) {
  await wait();
  const user = store.users.find((u) => u.email === String(email).trim().toLowerCase());
  if (!user || user.password !== password) fail(401, 'INVALID_CREDENTIALS');
  const { password: _pw, ...safe } = user;
  return { token: tokenOf(user), user: safe };
}

export async function register(name, email, password) {
  await wait();
  const mail = String(email).trim().toLowerCase();
  if (store.users.some((u) => u.email === mail)) fail(400, 'EMAIL_TAKEN');
  const user = { id: `u${store.seq++}`, name, email: mail, role: 'user', agent_id: null, password };
  store.users.push(user);
  const { password: _pw, ...safe } = user;
  return safe;
}

export async function getMe(token) {
  await wait(150);
  return userFromToken(token);
}

export async function getPlaces(params = {}) {
  await wait();
  let items = store.places;
  if (params.category) items = items.filter((p) => p.category === params.category);
  if (params.region_code) items = items.filter((p) => p.region_code.startsWith(params.region_code));
  if (params.outdoor !== undefined && params.outdoor !== null) {
    const want = String(params.outdoor) === 'true';
    items = items.filter((p) => p.outdoor === want);
  }
  return { items, total: items.length, page: 1 };
}

export async function getPlace(id) {
  await wait(250);
  const p = store.places.find((x) => x.id === id);
  if (!p) fail(404, 'PLACE_NOT_FOUND');
  return p;
}

export async function createPlace(token, place) {
  await wait();
  const user = userFromToken(token);
  if (user.role !== 'admin') fail(403, 'FORBIDDEN');
  if (store.places.some((p) => p.id === place.id)) fail(400, 'PLACE_EXISTS');
  store.places.push(place);
  return place;
}

export async function updatePlace(token, id, patch) {
  await wait();
  const user = userFromToken(token);
  if (user.role !== 'admin') fail(403, 'FORBIDDEN');
  const i = store.places.findIndex((p) => p.id === id);
  if (i < 0) fail(404, 'NOT_FOUND');
  store.places[i] = { ...store.places[i], ...patch };
  return store.places[i];
}

export async function deletePlace(token, id) {
  await wait();
  if (userFromToken(token).role !== 'admin') fail(403, 'FORBIDDEN');
  if (!store.places.some((p) => p.id === id)) fail(404, 'NOT_FOUND');
  store.places = store.places.filter((p) => p.id !== id);
  store.templates = store.templates
    .map((t) => ({ ...t, place_ids: t.place_ids.filter((x) => x !== id) }))
    .filter((t) => t.place_ids.length);
}

export async function deleteTemplate(token, id) {
  await wait();
  if (userFromToken(token).role !== 'admin') fail(403, 'FORBIDDEN');
  if (!store.templates.some((t) => t.id === id)) fail(404, 'NOT_FOUND');
  store.templates = store.templates.filter((t) => t.id !== id);
}

export async function createItinerary(token, payload) {
  await wait(1600);
  const user = userFromToken(token);
  const offset = diffDays(toISODate(), payload.start_date);
  if (offset < 0 || offset > RULES.maxStartDays) fail(422, 'DATE_OUT_OF_RANGE'); // sama dengan backend: tanggal lampau ditolak
  const it = makeItinerary(payload, user);
  store.itineraries.unshift(it);
  return it;
}

export async function getItineraries(token) {
  seed();
  await wait();
  const user = userFromToken(token);
  return store.itineraries.filter((i) => i.owner_id === user.id || user.id === 'u-demo');
}

export async function getItinerary(token, id) {
  seed();
  await wait();
  userFromToken(token);
  const it = store.itineraries.find((i) => i.id === id);
  if (!it) fail(404, 'NOT_FOUND');
  return it;
}

// Tiruan POST /itineraries/{id}/places: tempat ditaruh di akhir lalu jadwal dihitung ulang.
export async function addPlaceToItinerary(token, id, { place_id }) {
  await wait(600);
  userFromToken(token);
  const idx = store.itineraries.findIndex((i) => i.id === id);
  if (idx < 0) fail(404, 'NOT_FOUND');
  if (!store.places.some((p) => p.id === place_id)) fail(404, 'PLACE_NOT_FOUND');
  const it = store.itineraries[idx];
  const order = it.place_ids || [];
  if (order.includes(place_id)) fail(400, 'ALREADY_IN_ITINERARY');
  if (order.length >= 30) fail(400, 'TOO_MANY_PLACES');
  const next = [...order, place_id];
  store.itineraries[idx] = { ...it, place_ids: next, needs_refresh: false, ...schedule({ ...it, place_ids: next }, { order: next }) };
  return store.itineraries[idx];
}

// Tiruan POST /itineraries/{id}/meals: cukup dicatat di field meals (jadwal tidak dihitung ulang).
export async function addMeal(token, id, meal) {
  await wait(300);
  userFromToken(token);
  const idx = store.itineraries.findIndex((i) => i.id === id);
  if (idx < 0) fail(404, 'NOT_FOUND');
  const it = store.itineraries[idx];
  const meals = [...(it.meals || []), { id: `m_${Date.now().toString(16)}`, xplore_id: meal.xplore_id, date: meal.date || it.start_date, after_place_id: meal.after_place_id || null, visit_min: meal.visit_min || 60, source: 'bandung-xplore' }];
  store.itineraries[idx] = { ...it, meals };
  return store.itineraries[idx];
}

export async function updateItinerary(token, id, patch) {
  await wait(700);
  userFromToken(token);
  const idx = store.itineraries.findIndex((i) => i.id === id);
  if (idx < 0) fail(404, 'NOT_FOUND');
  const it = store.itineraries[idx];
  let next = { ...it };
  if (patch.status) next.status = patch.status;
  if (patch.order || patch.locked) {
    next = { ...next, needs_refresh: false, ...schedule(it, { order: patch.order, locked: patch.locked }) };
  }
  store.itineraries[idx] = next;
  return next;
}

export async function deleteItinerary(token, id) {
  await wait(500);
  userFromToken(token);
  const idx = store.itineraries.findIndex((i) => i.id === id);
  if (idx < 0) fail(404, 'NOT_FOUND');
  store.itineraries.splice(idx, 1);
  return null;
}

export async function shareItinerary(token, id) {
  await wait(600);
  userFromToken(token);
  const it = store.itineraries.find((i) => i.id === id);
  if (!it) fail(404, 'NOT_FOUND');
  if (it.status !== 'selesai') fail(400, 'NOT_FINISHED');
  const tpl = {
    id: `tpl-${it.id}`,
    source_itinerary_id: it.id,
    title: it.title,
    days: it.days,
    place_ids: it.day_plans.flatMap((d) => d.stops.map((s) => s.place_snapshot.id)),
    // tempat makan Xplore disimpan terpisah (usulan backend: templates.meals)
    meals: (it.meals || []).map((m) => ({
      xplore_id: m.xplore_id,
      name: DUMMY_FOOD.find((f) => String(f.id) === String(m.xplore_id))?.name || null,
      food_type: null,
      day: diffDays(it.start_date, m.date) + 1,
      after_place_id: m.after_place_id || null,
      visit_min: m.visit_min || null,
    })),
    featured: false,
    partner_label: null,
  };
  store.templates = [tpl, ...store.templates.filter((t) => t.id !== tpl.id)];
  return tpl;
}

export async function getTemplates(params = {}) {
  await wait();
  let items = store.templates;
  if (params.place_id) items = items.filter((t) => t.place_ids.includes(params.place_id));
  if (params.days) items = items.filter((t) => t.days === Number(params.days));
  return items;
}

// Sama dengan backend: dengan endDate hasilnya { days: [...] }
export async function getWeather(lat, lon, date, endDate) {
  await wait(200);
  if (!endDate) return { lat, lon, date, ...weatherFor(date) };
  const days = [];
  for (let d = date; d <= endDate && days.length < 16; d = addDays(d, 1)) days.push({ lat, lon, date: d, ...weatherFor(d) });
  return { days };
}

export async function estimateRoute(from, to, mode = 'driving') {
  await wait(200);
  return { ...travel(from, to, mode), source: 'estimate' };
}

// ---- Orkestrasi Rencana (tiruan) --------------------------------------------
export async function getStories(regionCodes = []) {
  await wait(600);
  const prefixes = regionCodes.map((c) => String(c).slice(0, 5));
  return DUMMY_STORIES.filter((s) => prefixes.some((p) => s.region_code.startsWith(p.slice(0, 5))));
}

// regionCode kosong = seluruh Bandung Raya. placeId mengutamakan acara di tempat itu.
export async function getEvents(regionCode, from, to, placeId) {
  await wait(700);
  const prefix = String(regionCode || '').slice(0, 5);
  return DUMMY_EVENTS.filter(
    (e) => (placeId ? e.place_id === placeId || e.region_code.startsWith(prefix) : e.region_code.startsWith(prefix)) && (!from || e.date >= from) && (!to || e.date <= to),
  ).sort((a, b) => a.date.localeCompare(b.date));
}

// GET /places/{id} Bandung Xplore (bentuk PlaceOut)
export async function getFoodDetail(id) {
  await wait(400);
  const detail = DUMMY_FOOD_DETAILS[id];
  if (!detail) fail(404, 'NOT_FOUND');
  return { ...detail };
}

export async function getNearbyFood(lat, lon) {
  await wait(800);
  return DUMMY_FOOD.map((f) => ({ ...f, distance_m: Math.round(haversineKm({ lat, lon }, f) * 1000) || f.distance_m }))
    .sort((a, b) => a.distance_m - b.distance_m)
    .slice(0, 3);
}


// ---- agen ------------------------------------------------------------------
// Meniru Bolang API v1.4.0: tarif per jam + minimal jam (min_hours), admin hanya memoderasi (hapus),
// agen baru lewat pengajuan, pesanan di /bookings dan /agent/bookings.
const LEGACY_HOURS = 8;
const PUBLIC_AGENT_KEYS = ['id', 'name', 'services', 'vehicle', 'capacity', 'price_guide_per_hour', 'price_transport_per_hour', 'min_hours'];
const publicAgent = (a) => ({
  ...Object.fromEntries(PUBLIC_AGENT_KEYS.map((k) => [k, a[k] ?? null])),
  price_guide_per_day: a.price_guide_per_hour == null ? null : a.price_guide_per_hour * LEGACY_HOURS,
  price_transport: a.price_transport_per_hour == null ? null : a.price_transport_per_hour * LEGACY_HOURS,
});
const rateOf = (a, services = a.services) => services.reduce((s, x) => s + ((x === 'pemandu' ? a.price_guide_per_hour : a.price_transport_per_hour) || 0), 0);
const cheapest = (a) => Math.min(...a.services.map((x) => (x === 'pemandu' ? a.price_guide_per_hour : a.price_transport_per_hour)).filter((p) => p != null), 1e12);
const normalizeWa = (v) => {
  let d = String(v || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = `62${d.slice(1)}`;
  return d;
};
const requireAdmin = (token) => {
  if (userFromToken(token).role !== 'admin') fail(403, 'FORBIDDEN');
};
const OPEN = ['menunggu', 'diterima'];

// Sama dengan _clean_agent di server: kosongkan field layanan yang tidak dipilih, wajibkan yang dipilih
function cleanAgent(d) {
  const out = { ...d, services: [...new Set(d.services || [])].sort() };
  if (!out.services.length || !out.name || !out.whatsapp) fail(422, 'VALIDATION_ERROR');
  if (!out.services.includes('pemandu')) out.price_guide_per_hour = null;
  else if (out.price_guide_per_hour == null) fail(422, 'VALIDATION_ERROR');
  if (!out.services.includes('transportasi')) Object.assign(out, { vehicle: null, capacity: null, price_transport_per_hour: null });
  else if (!out.vehicle || !out.capacity || out.price_transport_per_hour == null) fail(422, 'VALIDATION_ERROR');
  out.whatsapp = normalizeWa(out.whatsapp);
  if (out.whatsapp.length < 10 || out.whatsapp.length > 15) fail(422, 'VALIDATION_ERROR');
  out.min_hours = Number(out.min_hours) || 4;
  return out;
}

export async function getAgents({ service } = {}) {
  await wait();
  const items = store.agents
    .filter((a) => !service || a.services.includes(service))
    .sort((a, b) => (service ? rateOf(a, [service]) - rateOf(b, [service]) : cheapest(a) - cheapest(b)) || a.name.localeCompare(b.name))
    .map(publicAgent);
  return { data: items, page: 1, total: items.length };
}

export async function getAgent(id) {
  await wait(250);
  const a = store.agents.find((x) => x.id === id);
  if (!a) fail(404, 'AGENT_NOT_FOUND');
  return publicAgent(a);
}

export async function contactAgent(token, id, { people } = {}) {
  await wait(250);
  const a = store.agents.find((x) => x.id === id);
  if (!a) fail(404, 'AGENT_NOT_FOUND');
  const message = [`Halo ${a.name}, saya menemukan Anda di aplikasi Bolang.`, people ? `Jumlah: ${people} orang.` : null, 'Saya ingin tanya ketersediaan. Terima kasih.'].filter(Boolean).join('\n');
  return { agent_id: id, message, whatsapp_url: `https://wa.me/${a.whatsapp}?text=${encodeURIComponent(message)}` };
}

export async function adminGetAgents(token) {
  await wait();
  requireAdmin(token);
  const items = [...store.agents].sort((a, b) => a.name.localeCompare(b.name)).map((a) => ({ ...publicAgent(a), whatsapp: a.whatsapp, user_id: a.user_id ?? null, leads: { contact: 0, select: 0 } }));
  return { data: items, page: 1, total: items.length };
}

// Moderasi: ditolak bila agen masih punya pesanan menunggu/diterima
export async function deleteAgent(token, id) {
  await wait();
  requireAdmin(token);
  if (!store.agents.some((a) => a.id === id)) fail(404, 'NOT_FOUND');
  if (store.orders.some((o) => o.agent_id === id && OPEN.includes(o.status))) fail(409, 'AGENT_HAS_ACTIVE_BOOKINGS');
  store.agents = store.agents.filter((a) => a.id !== id);
  store.users.forEach((u) => {
    if (u.agent_id === id) u.agent_id = null;
  });
}

// ---- pengajuan jadi agen -----------------------------------------------------
const applicationOut = ({ email, user_name: userName, ...rest }, withUser = false) => (withUser ? { ...rest, email, user_name: userName } : rest);

// POST /agent-applications (isian AgentIn), status awal ditinjau
export async function submitAgentApplication(token, body) {
  await wait(700);
  const user = userFromToken(token);
  const data = cleanAgent(body);
  if (user.agent_id) fail(400, 'ALREADY_AGENT');
  if (store.applications.some((a) => a.user_id === user.id && a.status === 'ditinjau')) fail(400, 'APPLICATION_PENDING');
  const app = { id: `ap_${store.seq++}`, user_id: user.id, status: 'ditinjau', data, created_at: new Date().toISOString(), reject_reason: null, agent_id: null, reviewed_at: null, email: user.email, user_name: user.name };
  store.applications.unshift(app);
  return applicationOut(app);
}

// GET /agent-applications/me: pengajuan terbaru, atau 404 NOT_FOUND bila belum pernah mengajukan
export async function getMyAgentApplication(token) {
  await wait(250);
  const user = userFromToken(token);
  const app = store.applications.find((a) => a.user_id === user.id);
  if (!app) fail(404, 'NOT_FOUND');
  return applicationOut(app);
}

export async function adminGetApplications(token, { status } = {}) {
  await wait();
  requireAdmin(token);
  const items = store.applications.filter((a) => !status || a.status === status).map((a) => applicationOut(a, true));
  return { data: items, page: 1, total: items.length };
}

// PATCH /admin/agent-applications/{id} { action: setujui | tolak, reason? }
export async function reviewApplication(token, id, { action, reason } = {}) {
  await wait(600);
  requireAdmin(token);
  const app = store.applications.find((a) => a.id === id);
  if (!app) fail(404, 'NOT_FOUND');
  if (app.status !== 'ditinjau') fail(400, 'INVALID_STATUS');
  if (action === 'tolak') {
    if (!reason) fail(422, 'VALIDATION_ERROR');
    Object.assign(app, { status: 'ditolak', reject_reason: reason });
  } else {
    const u = store.users.find((x) => x.id === app.user_id);
    if (u?.agent_id) fail(400, 'ALREADY_AGENT');
    const agentId = `agt_${Date.now().toString(16).slice(-8)}`;
    store.agents.push({ ...app.data, id: agentId, user_id: app.user_id });
    if (u) u.agent_id = agentId;
    Object.assign(app, { status: 'disetujui', agent_id: agentId });
  }
  app.reviewed_at = new Date().toISOString();
  return applicationOut(app);
}

// ---- pesanan jasa agen (/bookings) -------------------------------------------
// Perkiraan sama dengan _estimate di server: jam tiap hari dari day_start sampai stop terakhir selesai
// (dibulatkan ke atas per 30 menit), minimal min_hours agen, × tarif per jam layanan yang dipilih.
function estimateFor(it, agent, services) {
  const rate = rateOf(agent, services);
  const days = dayHoursFromItinerary(it).map((d) => ({ date: d.date, start: d.start, end: d.end, hours: d.hours, billed_hours: Math.max(d.hours, agent.min_hours) }));
  const total_hours = days.reduce((s, d) => s + d.billed_hours, 0);
  return { rate_per_hour: rate, min_hours: agent.min_hours, days, total_hours, total: Math.round(total_hours * rate), note: 'Perkiraan. Harga final disepakati langsung dengan agen.' };
}

function bookingOut(o, { forAgent = false } = {}) {
  const shared = o.status === 'diterima' || o.status === 'selesai';
  const { user_id: userId, ...rest } = o;
  if (!forAgent) {
    const a = store.agents.find((x) => x.id === o.agent_id);
    return { ...rest, user_id: userId, agent: a ? { ...publicAgent(a), whatsapp: shared ? a.whatsapp : null } : null };
  }
  const it = store.itineraries.find((i) => i.id === o.itinerary_id);
  const u = store.users.find((x) => x.id === userId);
  return {
    ...rest,
    whatsapp: shared ? o.whatsapp : null,
    traveler_name: u?.name || null,
    itinerary: it
      ? {
          start_date: it.start_date,
          days: it.days,
          travel_mode: it.travel_mode,
          day_plans: (it.day_plans || []).map((d) => ({ date: d.date, places: (d.stops || []).map((s) => ({ name: s.place_snapshot?.name || s.name, start_time: s.start_time || s.arrival_time, departure_time: s.departure_time })) })),
        }
      : null,
  };
}

function ownBooking(token, id) {
  const user = userFromToken(token);
  const o = store.orders.find((x) => x.id === id);
  if (!o) fail(404, 'NOT_FOUND');
  if (o.user_id !== user.id) fail(403, 'FORBIDDEN');
  return o;
}

function myAgent(token) {
  const user = userFromToken(token);
  const a = store.agents.find((x) => x.user_id === user.id || x.id === user.agent_id);
  if (!a) fail(403, 'NOT_AGENT');
  return a;
}

function agentBooking(token, id) {
  const a = myAgent(token);
  const o = store.orders.find((x) => x.id === id);
  if (!o) fail(404, 'NOT_FOUND');
  if (o.agent_id !== a.id) fail(403, 'FORBIDDEN');
  return o;
}

function makeBooking(user, it, agent, body) {
  const services = [...new Set(body.services || agent.services)].sort();
  const now = new Date().toISOString();
  return {
    id: `bk_${(store.seq++).toString(16).padStart(10, '0')}`,
    itinerary_id: it.id,
    user_id: user.id,
    agent_id: agent.id,
    services,
    people: Number(body.people) || 1,
    pickup_point: body.pickup_point || '',
    pickup_time: body.pickup_time || '08:00',
    whatsapp: normalizeWa(body.whatsapp),
    note: body.note || null,
    status: 'menunggu',
    estimate: estimateFor(it, agent, services),
    reject_reason: null,
    final_price: null,
    payment_status: 'belum',
    paid_amount: 0,
    payment_note: null,
    created_at: now,
    updated_at: now,
  };
}

// POST /bookings
export async function createBooking(token, body) {
  seed();
  await wait(700);
  const user = userFromToken(token);
  const it = store.itineraries.find((i) => i.id === body.itinerary_id);
  if (!it) fail(404, 'NOT_FOUND');
  if (it.owner_id !== user.id) fail(403, 'FORBIDDEN');
  const agent = store.agents.find((a) => a.id === body.agent_id);
  if (!agent) fail(404, 'AGENT_NOT_FOUND');
  if (agent.user_id === user.id) fail(400, 'OWN_AGENT');
  if (!body.whatsapp || !body.pickup_point || String(body.pickup_point).length < 3 || !body.people) fail(422, 'VALIDATION_ERROR');
  const services = body.services || agent.services;
  if (services.includes('transportasi') && agent.capacity && Number(body.people) > agent.capacity) fail(422, 'OVER_CAPACITY');
  if (store.orders.some((o) => o.itinerary_id === it.id && OPEN.includes(o.status))) fail(400, 'BOOKING_EXISTS');
  const booking = makeBooking(user, it, agent, body);
  if (!booking.estimate.days.length) fail(400, 'EMPTY_ITINERARY');
  store.orders.unshift(booking);
  it.agent_id = agent.id;
  return bookingOut(booking);
}

// GET /bookings?itinerary_id=
export async function getBookings(token, { itinerary_id: itineraryId } = {}) {
  seed();
  await wait(300);
  const user = userFromToken(token);
  const items = store.orders.filter((o) => o.user_id === user.id && (!itineraryId || o.itinerary_id === itineraryId)).map((o) => bookingOut(o));
  return { data: items, page: 1, total: items.length };
}

// PATCH /bookings/{id} { status: 'dibatalkan' }
export async function patchBooking(token, id, { status } = {}) {
  await wait(400);
  const o = ownBooking(token, id);
  if (status !== 'dibatalkan') fail(422, 'VALIDATION_ERROR');
  if (!OPEN.includes(o.status)) fail(400, 'INVALID_STATUS');
  o.status = 'dibatalkan';
  o.updated_at = new Date().toISOString();
  return bookingOut(o);
}

// GET /agent/bookings?status=menunggu|diterima|riwayat
export async function getAgentBookings(token, { status } = {}) {
  seed();
  await wait();
  const a = myAgent(token);
  const mine = store.orders.filter((o) => o.agent_id === a.id);
  const rows = mine.filter((o) => (status === 'riwayat' ? !OPEN.includes(o.status) : !status || o.status === status));
  const counts = mine.reduce((m, o) => ({ ...m, [o.status]: (m[o.status] || 0) + 1 }), {});
  return { data: rows.map((o) => bookingOut(o, { forAgent: true })), page: 1, total: rows.length, counts };
}

// PATCH /agent/bookings/{id} { action: terima | tolak | selesai, reason? }
export async function agentActBooking(token, id, { action, reason } = {}) {
  await wait(500);
  const o = agentBooking(token, id);
  const allowed = { terima: 'menunggu', tolak: 'menunggu', selesai: 'diterima' }[action];
  if (!allowed) fail(422, 'VALIDATION_ERROR');
  if (o.status !== allowed) fail(400, 'INVALID_STATUS');
  if (action === 'tolak' && !reason) fail(422, 'VALIDATION_ERROR');
  o.status = { terima: 'diterima', tolak: 'ditolak', selesai: 'selesai' }[action];
  o.reject_reason = action === 'tolak' ? reason : null;
  o.updated_at = new Date().toISOString();
  return bookingOut(o, { forAgent: true });
}

// PATCH /agent/bookings/{id}/payment { payment_status, final_price?, paid_amount?, note? }
export async function agentBookingPayment(token, id, { payment_status: status, final_price: finalPrice, paid_amount: paidAmount, note } = {}) {
  await wait(500);
  const o = agentBooking(token, id);
  if (!['diterima', 'selesai'].includes(o.status)) fail(400, 'INVALID_STATUS');
  if (!['belum', 'dp', 'lunas'].includes(status)) fail(422, 'VALIDATION_ERROR');
  const price = finalPrice != null ? finalPrice : o.final_price || o.estimate.total;
  let paid = 0;
  if (status === 'lunas') paid = price;
  else if (status === 'dp') {
    if (!paidAmount || paidAmount >= price) fail(422, 'VALIDATION_ERROR');
    paid = paidAmount;
  }
  Object.assign(o, { final_price: price, payment_status: status, paid_amount: paid, payment_note: note ?? null, updated_at: new Date().toISOString() });
  return bookingOut(o, { forAgent: true });
}

// Contoh pesanan untuk akun agen demo (Sora Trip Bandung) dari akun demo utama
let ordersSeeded = false;
function seedOrders() {
  if (ordersSeeded) return;
  ordersSeeded = true;
  const owner = store.users[0];
  const [a, b, c] = store.itineraries.slice(-3);
  const sora = store.agents.find((x) => x.id === 'agt_sora');
  if (!sora) return;
  const base = { whatsapp: '081234567890', people: 4, pickup_time: '07:30', pickup_point: 'Stasiun Bandung, pintu selatan', note: 'Ada 1 orang tua, mohon jalan santai.' };
  const mk = (it, extra) => ({ ...makeBooking(owner, it, sora, base), ...extra });
  if (a) store.orders.push(mk(a, { id: 'bk_seed1' }));
  if (b) {
    const done = mk(b, { id: 'bk_seed2', status: 'selesai', payment_status: 'lunas' });
    store.orders.push({ ...done, final_price: done.estimate.total, paid_amount: done.estimate.total });
  }
  if (c) store.orders.push(mk(c, { id: 'bk_seed3', status: 'ditolak', reject_reason: 'Jadwal di tanggal itu sudah penuh' }));
}