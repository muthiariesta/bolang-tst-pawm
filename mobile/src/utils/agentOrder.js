import { formatRupiah } from './format';
import { allStops, isMealStop, itineraryTitle } from './itinerary';
import { toMinutes } from './openingHours';

export const DAY_START = '08:00'; // jam mulai bawaan bila jadwal belum ada (sama dengan penjadwal)

export function formatHours(h) {
  const n = Math.round((Number(h) || 0) * 2) / 2;
  return Number.isInteger(n) ? String(n) : String(n).replace('.', ',');
}

export function formatClockDot(hhmm) {
  return String(hhmm || '').replace(':', '.');
}

const pad = (n) => String(n).padStart(2, '0');
const toHHMM = (min) => `${pad(Math.floor(min / 60) % 24)}:${pad(Math.round(min % 60))}`;
const roundHalf = (h) => Math.round(h * 2) / 2;
const ceilHalf = (h) => Math.ceil(Math.round(h * 60) / 30) / 2; // dibulatkan ke atas per 30 menit

export function dayHoursFromItinerary(itinerary) {
  const dayStart = itinerary?.day_start || DAY_START;
  const start = toMinutes(dayStart) ?? toMinutes(DAY_START);
  return (itinerary?.day_plans || [])
    .map((d, i) => {
      const stops = d.stops || [];
      if (!stops.length) return null;
      const last = stops[stops.length - 1];
      const lastEnd = toMinutes(last.departure_time || last.end_time);
      const lastStart = toMinutes(last.start_time || last.arrival_time);
      const end = lastEnd ?? (lastStart != null ? lastStart + (Number(last.visit_min) || 0) : start);
      return { day: i + 1, date: d.date, start: toHHMM(start), end: toHHMM(end), hours: Math.max(0, ceilHalf((end - start) / 60)) };
    })
    .filter(Boolean)
    .map((d, i) => ({ ...d, day: i + 1 }));
}

export function dayHoursFromEstimate({ totalMin = 0, days = 1, maxHours = 10, startDate } = {}) {
  const n = Math.max(1, days);
  const perDay = Math.min(maxHours, Math.max(0.5, roundHalf(totalMin / n / 60)));
  const start = toMinutes(DAY_START);
  return Array.from({ length: n }, (_, i) => ({ day: i + 1, date: startDate || null, start: DAY_START, end: toHHMM(start + perDay * 60), hours: perDay }));
}

export function orderEstimate(agent, dayHours = []) {
  const minHours = Number(agent?.minHours) || 0;
  const perDay = dayHours.map((d) => ({ ...d, billed: Math.max(d.hours, minHours) }));
  const billedHours = perDay.reduce((s, d) => s + d.billed, 0);
  const rate = Number(agent?.ratePerHour) || 0;
  return { perDay, billedHours, rate, total: Math.round(billedHours * rate) };
}

export function estimateSentence(estimate) {
  const days = estimate.perDay.map((d) => {
    const minNote = d.billed > d.hours ? `, dihitung minimal ${formatHours(d.billed)} jam` : '';
    return `Hari ${d.day} pukul ${formatClockDot(d.start)} sampai ${formatClockDot(d.end)} (${formatHours(d.hours)} jam${minNote})`;
  });
  const joined = days.length > 1 ? `${days.slice(0, -1).join(', ')} dan ${days[days.length - 1]}` : days[0] || 'Rencana';
  return `${joined}. Total ${formatHours(estimate.billedHours)} jam × ${formatRupiah(estimate.rate)} = ${formatRupiah(estimate.total)}.`;
}

// ---- status pesanan --------------------------------------------------------
export const ORDER_STATUS = {
  menunggu: { label: 'Menunggu', tone: 'amber' },
  diterima: { label: 'Diterima', tone: 'green' },
  selesai: { label: 'Selesai', tone: 'green' },
  ditolak: { label: 'Ditolak', tone: 'red' },
  dibatalkan: { label: 'Dibatalkan', tone: 'neutral' },
};
export const orderStatus = (s) => ORDER_STATUS[s] || ORDER_STATUS.menunggu;

export const PAYMENT_STATUS = [
  { key: 'belum', label: 'Belum dibayar' },
  { key: 'dp', label: 'DP' },
  { key: 'lunas', label: 'Lunas' },
];
export const paymentLabel = (key) => PAYMENT_STATUS.find((p) => p.key === key)?.label || 'Belum dibayar';

export const ORDER_REJECT_REASONS = ['Jadwal di tanggal itu sudah penuh', 'Pemandu atau armada tidak tersedia', 'Rute di luar jangkauan layanan']; // sama dengan REJECT_REASONS di server
export const APPLICATION_REJECT_REASONS = ['Data usaha belum lengkap', 'Nomor WhatsApp tidak bisa dihubungi', 'Layanan belum sesuai ketentuan'];

export const APPLICATION_STATUS = {
  menunggu: { label: 'Baru', tone: 'amber' },
  disetujui: { label: 'Disetujui', tone: 'green' },
  ditolak: { label: 'Ditolak', tone: 'red' },
};

export function orderTitle(order) {
  return order?.itinerary?.title || (order?.itinerary?.day_plans ? itineraryTitle(order.itinerary) : 'Rencana perjalanan');
}

export function activeOrderFor(orders = [], itineraryId) {
  return orders
    .filter((o) => (o.itinerary_id ?? o.itinerary?.id) === itineraryId && o.status !== 'dibatalkan')
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0] || null;
}

export function orderStops(order) {
  const it = order?.itinerary || {};
  if (Array.isArray(it.places)) return { places: it.places, meals: it.meals || [] };
  const stops = allStops(it);
  return {
    places: stops.filter((s) => !isMealStop(s)).map((s) => s.place_snapshot || s),
    meals: stops.filter((s) => isMealStop(s)).map((s) => s.place_snapshot || s),
  };
}

export function isValidWhatsapp(value) {
  const phone = String(value || '').replace(/[^\d+]/g, '');
  return /^(\+62|62|0)8\d{7,12}$/.test(phone);
}

const RESPOND_HOURS = 24;

function orderItinerary(raw) {
  const it = raw.itinerary;
  if (!it) return { id: raw.itinerary_id };
  const day_plans = (it.day_plans || []).map((d) => ({
    date: d.date,
    stops: (d.stops || d.places || []).map((p) => (p.place_snapshot ? p : { place_snapshot: { name: p.name }, start_time: p.start_time, departure_time: p.departure_time })),
  }));
  return { id: raw.itinerary_id, title: it.title || null, start_date: it.start_date, days: it.days, travel_mode: it.travel_mode, day_plans };
}

export function toOrder(raw) {
  if (!raw) return null;
  const est = raw.estimate || {};
  const days = est.days || [];
  const perDay = days.map((d, i) => ({ day: i + 1, date: d.date, start: d.start, end: d.end, hours: d.hours, billed: d.billed_hours ?? d.hours }));
  const itinerary = orderItinerary(raw);
  const forAgent = 'traveler_name' in raw || Boolean(raw.itinerary);
  const created = Date.parse(raw.created_at || '');
  return {
    id: raw.id,
    status: raw.status,
    itinerary_id: raw.itinerary_id,
    agent_id: raw.agent_id,
    itinerary,
    agent: raw.agent || null,
    traveler: forAgent ? { name: raw.traveler_name || null, whatsapp: raw.whatsapp || null } : { name: null, whatsapp: raw.whatsapp || null },
    services: raw.services || [],
    start_date: itinerary.start_date || days[0]?.date || null,
    people: raw.people,
    pickup_time: raw.pickup_time,
    pickup_point: raw.pickup_point,
    note: raw.note || '',
    estimate: { hours: est.total_hours ?? 0, rate: est.rate_per_hour ?? 0, total: est.total ?? 0, minHours: est.min_hours ?? null, per_day: perDay },
    reason: raw.reject_reason ?? null,
    payment: { agreed_price: raw.final_price ?? null, status: raw.payment_status || 'belum', amount_received: raw.paid_amount ?? 0, note: raw.payment_note || '' },
    created_at: raw.created_at || null,
    respond_before: Number.isNaN(created) ? null : new Date(created + RESPOND_HOURS * 3600 * 1000).toISOString(),
  };
}

export function toPaymentBody({ agreed_price: agreedPrice, status, amount_received: received, note }) {
  return {
    payment_status: status,
    final_price: agreedPrice ?? null,
    paid_amount: status === 'dp' ? received : null,
    note: note || null,
  };
}
