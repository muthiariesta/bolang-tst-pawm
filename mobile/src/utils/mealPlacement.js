import { addDays } from './format';
import { toMinutes } from './openingHours';
import { isMealStop } from './itinerary';

const TRAVEL_GUESS_MIN = 15; // perkiraan waktu tempuh ke tempat makan (rute sebenarnya dihitung backend)
const DAY_START = '08:00';
const MEAL_PENALTY_MIN = 90; // hari yang sudah punya tempat makan kurang diutamakan, supaya menyebar
const MAX_MIDDAY_WAIT = 60; // di tengah hari jangan menunggu tempat makan buka lebih dari 1 jam (stop sesudahnya ikut tertunda)
const MIN_VISIT = 20; // batas backend (MealIn.visit_min 20–240)
const MAX_VISIT = 240;

// Jam makan ideal per jenis tempat makan (menit dari 00.00)
const TARGET = {
  makanan_berat: 12 * 60,
  sentra_kuliner: 12 * 60,
  jajanan: 15 * 60,
  kafe: 15 * 60 + 30,
  oleh_oleh: 16 * 60,
};

const clampVisit = (m) => Math.min(Math.max(Math.round(Number(m) || 60), MIN_VISIT), MAX_VISIT);

// 'YYYY-MM-DD' → 0 (Senin) … 6 (Minggu), sama dengan closed_days Bandung Xplore
export function weekdayIndex(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
}

function hoursOf(detail) {
  const open = toMinutes(detail?.open_time) ?? 0;
  let close = toMinutes(detail?.close_time) ?? 24 * 60 - 1;
  if (close <= open) close = 24 * 60 - 1;
  return { open, close };
}

// Jam ideal: tempat yang baru buka sore/malam → secepatnya setelah buka; selain itu menurut jenisnya
function targetOf(detail, open) {
  if (open >= 15 * 60) return open + 60;
  return Math.max(TARGET[detail?.food_type] ?? 12 * 60, open);
}

// Kandidat posisi pada satu hari: setelah setiap stop tempat wisata, atau di awal hari bila hari masih kosong.
function slotsOf(day, dayStartMin) {
  const stops = (day?.stops || []).filter((s) => !isMealStop(s));
  if (!stops.length) return [{ afterId: null, time: dayStartMin, last: true }];
  return stops.map((s, i) => ({
    afterId: s.place_snapshot?.id ?? s.place_id,
    time: (toMinutes(s.departure_time) ?? dayStartMin) + TRAVEL_GUESS_MIN,
    last: i === stops.length - 1,
  }));
}

export function bestMealSlot(itinerary, detail, mealsPerDay = {}) {
  if (!itinerary || !detail) return null;
  const visit = clampVisit(detail.avg_visit_minutes ?? detail.visit_min ?? detail.default_visit_min);
  const closed = new Set((detail.closed_days || []).map(Number));
  const { open, close } = hoursOf(detail);
  const target = targetOf(detail, open);
  const dayStartMin = toMinutes(itinerary.day_start || DAY_START) ?? 8 * 60;
  const limit = dayStartMin + (Number(itinerary.max_hours) || 10) * 60;
  const days = itinerary.days || itinerary.day_plans?.length || 1;

  let best = null;
  for (let i = 0; i < days; i += 1) {
    const date = itinerary.day_plans?.[i]?.date || addDays(itinerary.start_date, i);
    if (closed.has(weekdayIndex(date))) continue;
    const dayStops = (itinerary.day_plans?.[i]?.stops || []);
    const dayEnd = dayStops.length ? toMinutes(dayStops[dayStops.length - 1].departure_time) ?? dayStartMin : dayStartMin;
    // Menyelipkan makan di tengah hari menggeser stop sesudahnya; bila hari jadi melewati batas jam,
    // tempat wisata terakhir bisa terdorong ke hari lain, jadi posisi itu kurang diutamakan.
    const overflow = Math.max(0, dayEnd + visit + TRAVEL_GUESS_MIN - limit);
    for (const slot of slotsOf(itinerary.day_plans?.[i], dayStartMin)) {
      const begin = Math.max(slot.time, open);
      const end = begin + visit;
      if (end > close) continue; // tempat makan keburu tutup
      if (!slot.last && begin - slot.time > MAX_MIDDAY_WAIT) continue;
      if (slot.last && end > limit) continue; // di akhir hari: tidak boleh melewati batas jam harian
      const score = Math.abs(begin - target) + (begin - slot.time) + (mealsPerDay[date] || 0) * MEAL_PENALTY_MIN + (slot.last ? 0 : overflow * 2);
      if (!best || score < best.score) best = { score, date, after_place_id: slot.afterId, visit_min: visit };
    }
  }
  if (!best) return null;
  return { date: best.date, after_place_id: best.after_place_id, visit_min: best.visit_min };
}

export function mealRequest(f, itinerary, detail, index, mealsPerDay = {}) {
  const xplore_id = Number(String(f.xplore_id ?? f.id).replace(/^xplore:/, ''));
  // Dari itinerary lama (Usulan pengganti): tanggal, posisi & lama makan dipertahankan
  if (f.date) {
    return { xplore_id, date: f.date, ...(f.after_place_id ? { after_place_id: f.after_place_id } : {}), ...(f.visit_min ? { visit_min: f.visit_min } : {}) };
  }
  const slot = bestMealSlot(itinerary, detail, mealsPerDay);
  if (slot) {
    return { xplore_id, date: slot.date, ...(slot.after_place_id ? { after_place_id: slot.after_place_id } : {}), visit_min: slot.visit_min };
  }
  // Tidak ada hari yang cocok: tetap dikirim supaya muncul di "Tidak terjadwal" beserta alasannya
  return { xplore_id, date: addDays(itinerary.start_date, index % (itinerary.days || 1)) };
}