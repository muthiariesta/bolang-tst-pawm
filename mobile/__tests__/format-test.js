import { addDays, diffDays, formatDateLong, formatDateShort, formatDistance, formatDuration, initials, weatherIcon, relativeDayLabel, monthShort, formatDateRange, departureLabel } from '../src/utils/format';
import { buildOpeningHours, splitOpeningHours, getHoursForDate, normalizeOpeningHours, summarizeHours, dayKeyOf, formatHours } from '../src/utils/openingHours';

describe('format', () => {
  test('rentang tanggal itinerary & label keberangkatan', () => {
    expect(formatDateRange('2026-11-29', 2)).toBe('29–30 November 2026');
    expect(formatDateRange('2026-11-29', 2, { short: true })).toBe('29–30 Nov 2026');
    expect(formatDateRange('2026-11-30', 2)).toBe('30 Nov – 1 Des 2026');
    expect(formatDateRange('2026-12-06', 1)).toBe('6 Desember 2026');
    expect(departureLabel('2026-11-29', '2026-11-23')).toBe('Berangkat 6 hari lagi');
    expect(departureLabel('2026-11-24', '2026-11-23')).toBe('Berangkat besok');
    expect(departureLabel('2026-11-20', '2026-11-23')).toBe(null);
  });
  test('label hari relatif untuk pengumuman acara', () => {
    expect(relativeDayLabel('2026-11-22', '2026-11-22')).toBe('Hari ini');
    expect(relativeDayLabel('2026-11-23', '2026-11-22')).toBe('Besok');
    expect(relativeDayLabel('2026-11-29', '2026-11-22')).toBe('Min, 29 Nov');
    expect(monthShort('2026-12-06')).toBe('Des');
  });
  test('tanggal Indonesia', () => {
    expect(formatDateLong('2026-11-29')).toBe('Minggu, 29 November');
    expect(formatDateShort('2026-11-29')).toBe('29 Nov');
  });
  test('addDays & diffDays melewati akhir bulan', () => {
    expect(addDays('2026-11-30', 2)).toBe('2026-12-02');
    expect(diffDays('2026-11-22', '2026-12-07')).toBe(15);
  });
  test('jarak & durasi', () => {
    expect(formatDistance(850)).toBe('850 m');
    expect(formatDistance(6100)).toBe('6.1 km');
    expect(formatDuration(1080)).toBe('18 menit');
    expect(formatDuration(3900)).toBe('1 jam 5 menit');
  });
  test('ikon cuaca mengikuti ambang hujan 70%', () => {
    expect(weatherIcon(80)).toBe('rainy-outline');
    expect(weatherIcon(5)).toBe('sunny-outline');
  });
  test('inisial nama', () => {
    expect(initials('Sari Wulandari')).toBe('SW');
  });
});

describe('opening hours', () => {
  test('string tunggal berlaku setiap hari', () => {
    const week = normalizeOpeningHours('06:00-17:00');
    expect(week.mon).toEqual({ open: '06:00', close: '17:00' });
    expect(week.sun).toEqual({ open: '06:00', close: '17:00' });
  });
  test('objek per hari dengan hari libur', () => {
    const raw = buildOpeningHours({ open: '09:00', close: '15:30', closedDays: ['fri'] });
    expect(getHoursForDate(raw, '2026-11-27')).toBeNull(); // Jumat
    expect(getHoursForDate(raw, '2026-11-28')).toEqual({ open: '09:00', close: '15:30' });
    expect(summarizeHours(raw)).toBe('09:00–15:30 · tutup Jumat');
    expect(raw.mon).toEqual(['09:00', '15:30']); // bentuk yang diterima backend
  });
  test('splitOpeningHours mengisi ulang form admin', () => {
    const raw = buildOpeningHours({ open: '09:00', close: '15:30', closedDays: ['fri'] });
    expect(splitOpeningHours(raw)).toEqual({ open: '09:00', close: '15:30', closedDays: ['fri'], mixed: false });
    expect(splitOpeningHours({ ...raw, sat: ['07:00', '15:30'] }).mixed).toBe(true);
  });
  test('nama hari Indonesia & array juga diterima', () => {
    expect(normalizeOpeningHours({ senin: ['08:00', '16:00'] }).mon).toEqual({ open: '08:00', close: '16:00' });
    expect(normalizeOpeningHours(['08:00-12:00']).mon).toEqual({ open: '08:00', close: '12:00' });
  });
  test('dayKeyOf & formatHours', () => {
    expect(dayKeyOf('2026-11-29')).toBe('sun');
    expect(formatHours(null)).toBe('Tutup');
  });
});
