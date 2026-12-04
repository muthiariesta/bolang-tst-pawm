// URL diisi sebelum ApiService di-require (BASE_URL dibaca saat modul dimuat)
process.env.EXPO_PUBLIC_API_URL = 'https://bertigasamatitut.stei.fun/api';
process.env.EXPO_PUBLIC_ORCHESTRATOR_URL = '';
process.env.EXPO_PUBLIC_USE_DUMMY = 'false';

const Api = require('../src/services/ApiService');

const respond = (data, status = 200) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(data) });

describe('ApiService (Jelajah Rute)', () => {
  beforeEach(() => {
    global.fetch = jest.fn();
  });

  test('getPlaces membaca { data, total } dan mengirim query', async () => {
    fetch.mockReturnValueOnce(respond({ data: [{ id: 'curug-dago' }], page: 1, total: 1 }));
    const res = await Api.getPlaces({ outdoor: false, region_code: '32.73' });
    expect(res.items).toEqual([{ id: 'curug-dago' }]);
    expect(res.total).toBe(1);
    expect(fetch.mock.calls[0][0]).toBe('https://bertigasamatitut.stei.fun/api/places?limit=100&page=1&outdoor=false&region_code=32.73');
  });

  test('login mengirim email huruf kecil & mengembalikan token', async () => {
    fetch.mockReturnValueOnce(respond({ token: 'jwt-abc' }));
    const res = await Api.login(' Demo@Bolang.id ', 'bolang2026');
    expect(res.token).toBe('jwt-abc');
    const [url, opt] = fetch.mock.calls[0];
    expect(url).toMatch(/\/auth\/login$/);
    expect(JSON.parse(opt.body)).toEqual({ email: 'demo@bolang.id', password: 'bolang2026' });
  });

  test('galat backend diubah menjadi pesan ramah', async () => {
    fetch.mockReturnValueOnce(respond({ error: 'INVALID_CREDENTIALS', message: 'Invalid credentials' }, 401));
    await expect(Api.login('a@b.co', 'salahsalah')).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS', message: 'Email atau kata sandi salah.' });
  });

  test('createItinerary mengirim Bearer token & payload', async () => {
    fetch.mockReturnValueOnce(respond({ id: 'it1', status: 'draft', day_plans: [] }));
    const payload = { place_ids: ['museum-geologi'], start_point: { lat: -6.92, lon: 107.6 }, start_date: '2026-11-28', days: 1, travel_mode: 'driving' };
    await Api.createItinerary('jwt-abc', payload);
    const [url, opt] = fetch.mock.calls[0];
    expect(url).toBe('https://bertigasamatitut.stei.fun/api/itineraries');
    expect(opt.method).toBe('POST');
    expect(opt.headers.Authorization).toBe('Bearer jwt-abc');
    expect(JSON.parse(opt.body)).toEqual(payload);
  });

  test('server tidak terjangkau -> pesan koneksi', async () => {
    fetch.mockImplementationOnce(() => Promise.reject(new TypeError('Network request failed')));
    await expect(Api.getTemplates()).rejects.toMatchObject({ code: 'NETWORK' });
  });

  test('orkestrasi belum dikonfigurasi -> NO_ORCHESTRATOR (bagian konteks disembunyikan)', async () => {
    await expect(Api.getNearbyFood(-6.9, 107.6)).rejects.toMatchObject({ code: 'NO_ORCHESTRATOR' });
    expect(fetch).not.toHaveBeenCalled();
  });

  test('buildQuery melewati nilai kosong', () => {
    expect(Api.buildQuery({ a: 1, b: undefined, c: '', d: ['32.73', '32.17'] })).toBe('?a=1&d=32.73%2C32.17');
  });
});
