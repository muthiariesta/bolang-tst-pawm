// Teks jadwal acara budaya untuk modal & carousel pengumuman.
import { diffDays, formatDateLong, formatDateShort, relativeDayLabel, toISODate } from './format';

// '19.00' dari '19:00' atau '19:00:00'
export function formatTime(t) {
  if (!t || !/^\d{1,2}:\d{2}/.test(t)) return null;
  return t.slice(0, 5).replace(':', '.');
}

// Acara satu hari: 'Senin, 8 Desember · 19.00'
// Acara beberapa hari: 'Setiap hari, 1 Jan – 31 Des 2026'
export function eventScheduleLabel(e) {
  if (!e) return '';
  const time = formatTime(e.time);
  const start = e.start_date || e.date;
  const end = e.end_date || start;
  if (start && end && end > start) {
    const sameYear = start.slice(0, 4) === end.slice(0, 4);
    const range = `${formatDateShort(start)}${sameYear ? '' : ` ${start.slice(0, 4)}`} – ${formatDateShort(end)} ${end.slice(0, 4)}`;
    return [`Setiap hari, ${range}`, time].filter(Boolean).join(' · ');
  }
  return [formatDateLong(e.date || start), time].filter(Boolean).join(' · ');
}

// Label pendek untuk pil sorotan: 'Hari ini', 'Besok', 'Sab, 13 Des'; acara yang sedang berlangsung = 'Hari ini'
export function eventDayLabel(e, today = toISODate()) {
  const start = e?.start_date || e?.date;
  const end = e?.end_date || start;
  if (start && end && start <= today && end >= today) return 'Hari ini';
  return relativeDayLabel(e?.date || start, today);
}

// Sisa hari sampai acara berakhir (untuk carousel): 'Sampai 31 Des' atau null
export function eventUntilLabel(e, today = toISODate()) {
  const end = e?.end_date;
  if (!end || end === (e.start_date || e.date) || diffDays(today, end) < 1) return null;
  return `Sampai ${formatDateShort(end)}`;
}

// 'Outdoor' / 'Indoor' (sama dengan pilihan filter di Jelajahi), null bila tidak diketahui
export function eventSettingLabel(e) {
  if (e?.outdoor === true) return 'Outdoor';
  if (e?.outdoor === false) return 'Indoor';
  return null;
}

// ikon pasangan label di atas
export function eventSettingIcon(e) {
  return e?.outdoor === false ? 'home-outline' : 'sunny-outline';
}
