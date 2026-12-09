import { validateAkun, validateItinerary, validatePlace, slugify, hasErrors } from '../src/utils/validators';

describe('validateAkun', () => {
  const valid = { nama: 'Sari', email: 'sari@email.com', password: 'rahasia123' };

  test('login valid -> tidak ada error', () => {
    expect(validateAkun(valid, 'login')).toEqual({});
  });
  test('login tidak butuh nama', () => {
    expect(validateAkun({ ...valid, nama: '' }, 'login')).toEqual({});
  });
  test('daftar wajib nama', () => {
    expect(validateAkun({ ...valid, nama: ' ' }, 'daftar').nama).toBe('Nama wajib diisi');
  });
  test('email salah format & kata sandi pendek -> 2 error', () => {
    const errors = validateAkun({ ...valid, email: 'sari@', password: '123' }, 'login');
    expect(Object.keys(errors)).toEqual(['email', 'password']);
  });
});

describe('validateItinerary', () => {
  const base = { placeIds: ['curug-dago'], startPoint: { lat: -6.92, lon: 107.6 }, startDate: '2026-11-28', days: 2, today: '2026-11-22' };

  test('data valid', () => {
    expect(validateItinerary(base)).toEqual({});
  });
  test('tanpa tempat -> error places', () => {
    expect(validateItinerary({ ...base, placeIds: [] }).places).toBeTruthy();
  });
  test('tanggal lampau ditolak, lewat jangkauan cuaca boleh, lebih dari 1 tahun ditolak', () => {
    expect(validateItinerary({ ...base, startDate: '2026-11-21' }).startDate).toMatch(/masa lalu/);
    expect(validateItinerary({ ...base, startDate: '2026-12-31' }).startDate).toBe(undefined);
    expect(validateItinerary({ ...base, startDate: '2027-11-23' }).startDate).toMatch(/1 tahun/);
  });
  test('jumlah hari di luar 1-7 ditolak', () => {
    expect(validateItinerary({ ...base, days: 0 }).days).toBeTruthy();
    expect(validateItinerary({ ...base, days: 8 }).days).toBeTruthy();
  });
});

describe('validatePlace (aturan bisnis 9)', () => {
  const place = {
    name: 'Curug Cimahi', id: 'curug-cimahi', lat: '-6.8179', lon: '107.5503', region_code: '32.17.01', category: 'curug',
    open: '06:00', close: '17:00', closedDays: [], default_visit_min: '60', verified_at: '2026-11-22', outdoor: true,
  };

  test('data lengkap valid', () => {
    expect(validatePlace(place)).toEqual({});
  });
  test('koordinat di luar Bandung Raya ditolak', () => {
    expect(validatePlace({ ...place, lat: '-6.2', lon: '106.8' }).lat).toBe('Koordinat di luar Bandung Raya');
  });
  test('kode wilayah harus format Kemendagri', () => {
    expect(validatePlace({ ...place, region_code: '3217' }).region_code).toBeTruthy();
  });
  test('jam tutup harus setelah jam buka', () => {
    expect(validatePlace({ ...place, open: '17:00', close: '08:00' }).close).toBeTruthy();
  });
  test('slugify membuat ID dari nama', () => {
    expect(slugify('Curug Cimahi (Lembang)')).toBe('curug-cimahi-lembang');
    expect(hasErrors({})).toBe(false);
  });
});
