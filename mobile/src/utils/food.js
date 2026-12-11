import { formatRupiah } from './format';

const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DAY_NAMES = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const DAY_ALIASES = {
  mon: 0, monday: 0, senin: 0, sen: 0,
  tue: 1, tuesday: 1, selasa: 1, sel: 1,
  wed: 2, wednesday: 2, rabu: 2, rab: 2,
  thu: 3, thursday: 3, kamis: 3, kam: 3,
  fri: 4, friday: 4, jumat: 4, "jum'at": 4, jum: 4,
  sat: 5, saturday: 5, sabtu: 5, sab: 5,
  sun: 6, sunday: 6, minggu: 6, min: 6, ahad: 6,
};

const first = (obj, keys) => keys.map((k) => obj?.[k]).find((v) => v !== undefined && v !== null && v !== '');

// '17:00' / '17.00' / '1700' → '17:00'
export function normalizeClock(v) {
  if (v == null) return null;
  const m = String(v).trim().match(/^(\d{1,2})[:.]?(\d{2})/);
  if (!m) return null;
  return `${m[1].padStart(2, '0')}:${m[2]}`;
}
const dot = (hhmm) => (hhmm ? hhmm.replace(':', '.') : '');

// Hari buka → indeks 0 (Senin) … 6 (Minggu). Terima array nama/angka, string "fri,sat,sun", atau objek jam buka per hari.
export function openDayIndexes(food) {
  const hours = first(food, ['opening_hours', 'hours']);
  if (hours && typeof hours === 'object' && !Array.isArray(hours)) {
    return DAY_KEYS.map((k, i) => (hours[k] ? i : null)).filter((i) => i != null);
  }
  // Bandung Xplore: closed_days [0..6], 0 = Senin … 6 = Minggu (hari tutup, bukan hari buka)
  if (Array.isArray(food?.closed_days)) {
    const closed = new Set(food.closed_days.map(Number));
    return [0, 1, 2, 3, 4, 5, 6].filter((i) => !closed.has(i));
  }
  let days = first(food, ['open_days', 'days_open', 'operating_days']);
  if (!days) return null;
  if (typeof days === 'string') days = days.split(/[,\s/]+/);
  const idx = days
    .map((d) => (typeof d === 'number' ? (d + 6) % 7 : DAY_ALIASES[String(d).trim().toLowerCase()]))
    .filter((i) => i != null);
  return idx.length ? [...new Set(idx)].sort((a, b) => a - b) : null;
}

// [4,5,6] → 'Jumat sampai Minggu' · [0,2] → 'Senin, Rabu'
function dayRange(idx) {
  if (!idx.length) return '';
  const consecutive = idx.every((d, i) => i === 0 || d === idx[i - 1] + 1);
  if (consecutive && idx.length >= 3) return `${DAY_NAMES[idx[0]]} sampai ${DAY_NAMES[idx[idx.length - 1]]}`;
  return idx.map((i) => DAY_NAMES[i]).join(', ');
}

// 'Buka Jumat sampai Minggu. Tutup Senin sampai Kamis.' · null bila setiap hari buka / tidak ada data
export function openDaysSentence(food) {
  const idx = openDayIndexes(food);
  if (!idx) return null;
  if (idx.length === 7) return 'Buka setiap hari.';
  const closed = DAY_NAMES.map((_, i) => i).filter((i) => !idx.includes(i));
  return `Buka ${dayRange(idx)}. Tutup ${dayRange(closed)}.`;
}

// { open: '17:00', close: '23:59' } untuk hari ini (atau jam umum)
export function todayHours(food, date = new Date()) {
  const dayIdx = (date.getDay() + 6) % 7;
  const hours = first(food, ['opening_hours', 'hours']);
  if (hours && typeof hours === 'object' && !Array.isArray(hours)) {
    const h = hours[DAY_KEYS[dayIdx]];
    if (!h) return { open: null, close: null, closedToday: true };
    const [o, c] = Array.isArray(h) ? h : [h.open, h.close];
    return { open: normalizeClock(o), close: normalizeClock(c), closedToday: false };
  }
  const idx = openDayIndexes(food);
  return {
    open: normalizeClock(first(food, ['open_time', 'opens_at', 'open_at', 'open'])),
    close: normalizeClock(first(food, ['close_time', 'closes_at', 'close_at', 'close'])),
    closedToday: Boolean(idx && !idx.includes(dayIdx)),
  };
}

// Kartu besar "Buka 17.00 sampai 23.59" + keterangan
export function hoursSummary(rawFood, date = new Date()) {
  const food = { ...rawFood, open_now: rawFood?.open_now ?? rawFood?.is_open_now };
  const h = todayHours(food, date);
  if (h.closedToday) return { value: 'Tutup hari ini', label: openDaysSentence(food) || 'Cek hari buka', short: 'Tutup', tone: 'red' };
  if (!h.open && !h.close) {
    if (food?.open_now === false) return { value: 'Sedang tutup', label: 'Jam buka belum tersedia', short: 'Tutup', tone: 'red' };
    if (food?.open_now === true) return { value: 'Sedang buka', label: 'Jam buka belum tersedia', short: 'Buka', tone: 'green' };
    return { value: 'Jam buka belum tersedia', label: 'Status hari ini', short: '–', tone: 'neutral' };
  }
  const value = h.open && h.close ? `Buka ${dot(h.open)} sampai ${dot(h.close)}` : h.close ? `Buka sampai ${dot(h.close)}` : `Buka mulai ${dot(h.open)}`;
  const late = h.close && (h.close >= '23:00' || h.close < '04:00');
  const label = food?.open_now === false ? 'Sedang tutup sekarang' : late ? 'Buka sampai larut malam' : 'Jam buka hari ini';
  return { value, label, short: h.open ? `Buka ${dot(h.open)}` : 'Buka', tone: food?.open_now === false ? 'red' : 'green' };
}

const PRICE_LABELS = ['Murah', 'Sedang', 'Agak mahal', 'Mahal'];
export function priceLabel(level) {
  const n = Number(level);
  if (!n) return '–';
  return PRICE_LABELS[Math.min(Math.max(Math.round(n), 1), 4) - 1];
}

// Kisaran harga per orang dari dokumentasi Bandung Xplore: 1 <25rb, 2 25-50rb, 3 50-100rb, 4 >100rb
const PRICE_RANGES = ['Di bawah Rp25 rb', 'Rp25–50 rb', 'Rp50–100 rb', 'Di atas Rp100 rb'];
export function priceRange(level) {
  const n = Number(level);
  if (!n) return null;
  return `${PRICE_RANGES[Math.min(Math.max(Math.round(n), 1), 4) - 1]} per orang`;
}

export function visitMinutes(food) {
  const v = Number(first(food, ['avg_visit_minutes', 'visit_duration_min', 'avg_visit_min', 'duration_min', 'visit_min', 'estimated_duration_min']));
  return v > 0 ? Math.round(v) : null;
}

// 0 → 'Gratis' · 15000 → 'Rp15.000' · teks dibiarkan · null bila tidak ada data
export function ticketLabel(food) {
  const v = first(food, ['ticket_price', 'entry_fee', 'ticket', 'entrance_fee']);
  if (v == null) return null;
  if (typeof v === 'number' || /^\d+$/.test(String(v))) return Number(v) === 0 ? 'Gratis' : formatRupiah(v);
  return String(v);
}

export function signatureMenu(food) {
  const v = first(food, ['signature_menu', 'signature_menus', 'menu_andalan', 'menu']);
  if (!v) return [];
  return (Array.isArray(v) ? v : String(v).split(',')).map((m) => String(m).trim()).filter(Boolean);
}

const capitalize = (t) => String(t).trim().replace(/^\w/, (c) => c.toUpperCase()).replace(/\.?$/, '.');

// Jam ramai dari peak_hint Bandung Xplore, mis. "sedang jam ramai sampai 21.00" → "Sedang jam ramai sampai 21.00."
export function peakText(food) {
  const hint = first(food, ['peak_hint', 'busy_hours', 'crowded_hours']);
  if (!hint) return null;
  return Array.isArray(hint) ? `Ramai pukul ${hint.join(', ')}.` : capitalize(hint);
}

// parking { type: luas|sedang|terbatas|tidak_ada, capacity, vehicle } → kalimat
const PARKING_TYPE = { luas: 'Parkir luas', sedang: 'Parkir cukup', terbatas: 'Parkir terbatas', tidak_ada: 'Tidak ada area parkir khusus' };
export function parkingText(food) {
  const p = first(food, ['parking', 'parking_info', 'parking_note', 'parking_available']);
  if (p == null) return null;
  if (p === true) return 'Tersedia area parkir.';
  if (p === false) return 'Tidak ada area parkir khusus.';
  if (typeof p !== 'object') return String(p);
  if (p.type === 'tidak_ada') return 'Tidak ada area parkir khusus.';
  const head = PARKING_TYPE[p.type] || 'Ada area parkir';
  const vehicle = p.vehicle ? ` untuk ${p.vehicle === 'keduanya' || p.vehicle === 'semua' ? 'mobil dan motor' : p.vehicle}` : '';
  const cap = Number(p.capacity) > 0 ? `, sekitar ${p.capacity} kendaraan` : '';
  return `${head}${vehicle}${cap}.`;
}

// Daftar "Info sebelum datang": [{ key, icon, tone, text }]
export function visitTips(food) {
  const tips = [];
  const peak = peakText(food);
  if (peak) tips.push({ key: 'ramai', icon: 'alarm-outline', tone: 'amber', text: peak });
  const days = openDaysSentence(food);
  if (days && days !== 'Buka setiap hari.') tips.push({ key: 'hari', icon: 'calendar-clear-outline', tone: 'red', text: days });
  const parking = parkingText(food);
  if (parking) tips.push({ key: 'parkir', icon: 'car-outline', tone: 'purple', text: parking });
  const rain = first(food, ['rain_friendly', 'indoor', 'covered']);
  if (rain != null) {
    tips.push({
      key: 'hujan',
      icon: 'rainy-outline',
      tone: 'blue',
      text: rain ? 'Ada area beratap, tetap nyaman saat hujan.' : 'Area terbuka, kurang nyaman saat hujan. Cek cuaca sebelum berangkat.',
    });
  }
  const halal = first(food, ['halal', 'halal_status']);
  if (halal != null) {
    const partial = (typeof halal === 'string' && /sebagian|partial|campur/i.test(halal)) || (halal === false && /tidak semua halal|campur/i.test(String(food?.description || '')));
    const text =
      halal === true || /^(ya|yes|halal)$/i.test(String(halal))
        ? 'Semua menu halal.'
        : partial
          ? 'Tidak semua menu halal. Tanyakan langsung ke penjual.'
          : 'Belum terdaftar halal. Tanyakan langsung ke penjual.';
    tips.push({ key: 'halal', icon: 'information-circle-outline', tone: 'purple', text });
  }
  return tips;
}

// Badge di foto: "Sedang ramai" (is_peak_now)
export function statusBadges(food) {
  return food?.is_peak_now ? [{ key: 'ramai', label: 'Sedang ramai', tone: 'amber' }] : [];
}

export function mergeFood(summary, detail) {
  if (!detail) return summary;
  const merged = { ...detail };
  Object.entries(summary || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') merged[k] = v;
  });
  if (merged.open_now == null && detail.is_open_now != null) merged.open_now = detail.is_open_now;
  return merged;
}

export function aboutText(food) {
  const desc = first(food, ['description', 'summary', 'about']);
  const address = first(food, ['address', 'alamat']);
  return [desc ? String(desc).trim().replace(/\.?$/, '.') : null, address ? `Alamat: ${String(address).trim().replace(/\.?$/, '.')}` : null].filter(Boolean).join(' ');
}