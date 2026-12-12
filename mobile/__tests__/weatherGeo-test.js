// utils/weather (kode WMO → label & ikon) dan utils/geo (haversine, batas Bandung Raya, proyeksi peta, path SVG).
import { describeWeather } from '../src/utils/weather';
import { haversineKm, isInBandungRaya, projectPoints, smoothPath, BANDUNG_RAYA } from '../src/utils/geo';

describe('describeWeather', () => {
  test.each([
    [0, 'Cerah', 'sunny'],
    [2, 'Berawan sebagian', 'partly-sunny'],
    [3, 'Mendung', 'cloudy'],
    [45, 'Berkabut', 'cloudy'],
    [53, 'Gerimis', 'rainy'],
    [63, 'Hujan', 'rainy'],
    [81, 'Hujan lokal', 'rainy'],
    [95, 'Hujan petir', 'thunderstorm'],
    ['61', 'Hujan', 'rainy'],
  ])('kode WMO %p → %s', (code, label, icon) => {
    expect(describeWeather({ weather_code: code })).toEqual({ label, icon });
  });

  test('tanpa kode: perkiraan dari peluang hujan', () => {
    expect(describeWeather({ precipitation_probability: 85 }).label).toBe('Kemungkinan hujan');
    expect(describeWeather({ precipitation_probability: 50 }).label).toBe('Berawan');
    expect(describeWeather({ precipitation_probability: 25 }).label).toBe('Cerah berawan');
    expect(describeWeather({ precipitation_probability: 5 }).label).toBe('Cerah');
    expect(describeWeather({ weather_code: 1234, precipitation_probability: 5 }).label).toBe('Cerah'); // kode tak dikenal
  });

  test('data kosong → belum diketahui; ikon tanpa akhiran -outline', () => {
    const d = describeWeather(null);
    expect(d.label).toBe('Belum diketahui');
    expect(d.icon).not.toMatch(/-outline$/);
    expect(describeWeather({ precipitation_probability: 85 }).icon).not.toMatch(/-outline$/);
  });
});

describe('geo', () => {
  const gedungSate = { lat: -6.9025, lon: 107.6188 };
  const kawahPutih = { lat: -7.1662, lon: 107.4021 };

  test('haversineKm: jarak garis lurus masuk akal dan simetris', () => {
    const km = haversineKm(gedungSate, kawahPutih);
    expect(km).toBeGreaterThan(35);
    expect(km).toBeLessThan(40);
    expect(haversineKm(kawahPutih, gedungSate)).toBeCloseTo(km, 6);
    expect(haversineKm(gedungSate, gedungSate)).toBe(0);
    expect(haversineKm(null, gedungSate)).toBeNull();
  });

  test('isInBandungRaya: di dalam, di batas, dan di luar kotak', () => {
    expect(isInBandungRaya(gedungSate.lat, gedungSate.lon)).toBe(true);
    expect(isInBandungRaya(kawahPutih.lat, kawahPutih.lon)).toBe(true);
    expect(isInBandungRaya(BANDUNG_RAYA.minLat, BANDUNG_RAYA.maxLon)).toBe(true);
    expect(isInBandungRaya(-6.2, 106.8)).toBe(false); // Jakarta
    expect(isInBandungRaya(-7.8, 110.4)).toBe(false); // Yogyakarta
  });

  test('projectPoints: titik masuk ke kotak dengan margin; utara di atas, timur di kanan', () => {
    expect(projectPoints([], 300, 200)).toEqual([]);
    const pts = projectPoints([gedungSate, kawahPutih], 300, 200, 20);
    pts.forEach((p) => {
      expect(p.x).toBeGreaterThanOrEqual(20);
      expect(p.x).toBeLessThanOrEqual(280);
      expect(p.y).toBeGreaterThanOrEqual(20);
      expect(p.y).toBeLessThanOrEqual(180);
    });
    expect(pts[0].y).toBeLessThan(pts[1].y); // Gedung Sate lebih ke utara
    expect(pts[0].x).toBeGreaterThan(pts[1].x); // dan lebih ke timur
    expect(pts[0]).toEqual(expect.objectContaining(gedungSate));
  });

  test('projectPoints: satu titik tidak membagi dengan nol dan tetap di dalam kotak', () => {
    const [p] = projectPoints([gedungSate], 300, 200);
    expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    expect(p.x).toBeGreaterThanOrEqual(28);
    expect(p.x).toBeLessThanOrEqual(272);
    expect(p.y).toBeGreaterThanOrEqual(28);
    expect(p.y).toBeLessThanOrEqual(172);
  });

  test('smoothPath: kosong untuk < 2 titik, kurva C untuk tiap ruas', () => {
    expect(smoothPath([{ x: 1, y: 1 }])).toBe('');
    const d = smoothPath([{ x: 0, y: 0 }, { x: 10, y: 20 }, { x: 30, y: 5 }]);
    expect(d.startsWith('M 0.0 0.0')).toBe(true);
    expect(d.match(/ C /g)).toHaveLength(2);
    expect(d.endsWith('30.0 5.0')).toBe(true);
  });
});
