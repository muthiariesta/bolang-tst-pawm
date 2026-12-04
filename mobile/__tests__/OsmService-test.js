const Osm = require('../src/services/OsmService');

const respond = (data, status = 200) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(data) });

describe('OsmService (OSRM & Nominatim)', () => {
  beforeEach(() => {
    global.fetch = jest.fn();
  });

  test('getRouteGeometry memanggil OSRM dengan urutan lon,lat dan membaca GeoJSON', async () => {
    fetch.mockReturnValueOnce(respond({ code: 'Ok', routes: [{ geometry: { coordinates: [[107.6071, -6.9218], [107.61, -6.91], [107.6188, -6.9025]] } }] }));
    const line = await Osm.getRouteGeometry([{ lat: -6.9218, lon: 107.6071 }, { lat: -6.9025, lon: 107.6188 }], 'driving');
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toBe('https://router.project-osrm.org/route/v1/driving/107.607100,-6.921800;107.618800,-6.902500?overview=full&geometries=geojson');
    expect(Boolean(opts.headers['User-Agent'])).toBe(true);
    expect(line[0]).toEqual({ lat: -6.9218, lon: 107.6071 });
    expect(line.length).toBe(3);
  });

  test('getRouteGeometry gagal bila OSRM tidak menemukan rute', async () => {
    fetch.mockReturnValueOnce(respond({ code: 'NoRoute', routes: [] }));
    let error = null;
    try {
      await Osm.getRouteGeometry([{ lat: -6.9, lon: 107.6 }, { lat: -6.8, lon: 107.7 }]);
    } catch (e) {
      error = e;
    }
    expect(error && error.message).toBe('NoRoute');
  });

  test('searchLocation memakai Nominatim terbatas Bandung Raya & membuang hasil di luar', async () => {
    fetch.mockReturnValueOnce(
      respond([
        { osm_type: 'way', osm_id: 1, name: 'Institut Teknologi Bandung', display_name: 'Institut Teknologi Bandung, Jalan Ganesa, Coblong, Bandung, Jawa Barat', lat: '-6.8915', lon: '107.6107' },
        { osm_type: 'node', osm_id: 2, name: 'Bandung', display_name: 'Bandung, Jakarta', lat: '-6.2', lon: '106.8' },
      ]),
    );
    const res = await Osm.searchLocation('itb');
    const url = fetch.mock.calls[0][0];
    expect(url.startsWith('https://nominatim.openstreetmap.org/search?q=itb&format=jsonv2')).toBe(true);
    expect(url.includes('bounded=1')).toBe(true);
    expect(res.length).toBe(1);
    expect(res[0]).toEqual({ key: 'osm-way-1', label: 'Institut Teknologi Bandung', subtitle: 'Jalan Ganesa, Coblong, Bandung', lat: -6.8915, lon: 107.6107, source: 'osm' });
  });

  test('searchLocation tidak memanggil server untuk kata < 3 huruf', async () => {
    expect(await Osm.searchLocation('it')).toEqual([]);
    expect(fetch.mock.calls.length).toBe(0);
  });
});
