import { lonLatToPixel, fitZoom, buildViewport, TILE_SIZE } from '../src/utils/mapTiles';
import { tileUrl } from '../src/services/OsmService';

describe('peta OpenStreetMap (slippy map)', () => {
  test('koordinat (0,0) ada di tengah dunia', () => {
    const p = lonLatToPixel(0, 0, 1);
    expect(Math.round(p.x)).toBe(TILE_SIZE);
    expect(Math.round(p.y)).toBe(TILE_SIZE);
  });
  test('zoom menyesuaikan sebaran titik', () => {
    const dekat = [{ lat: -6.9218, lon: 107.6071 }, { lat: -6.9025, lon: 107.6188 }];
    const jauh = [{ lat: -6.9218, lon: 107.6071 }, { lat: -7.1661, lon: 107.4021 }];
    expect(fitZoom(dekat, 360, 200) > fitZoom(jauh, 360, 200)).toBe(true);
  });
  test('viewport memuat semua titik di dalam kotak & tile menutupi layar', () => {
    const pts = [{ lat: -6.9218, lon: 107.6071 }, { lat: -6.8344, lon: 107.6635 }, { lat: -6.8311, lon: 107.4326 }];
    const v = buildViewport(pts, 360, 200);
    pts.forEach((p) => {
      const s = v.project(p.lat, p.lon);
      expect(s.x >= 0 && s.x <= 360 && s.y >= 0 && s.y <= 200).toBe(true);
    });
    expect(v.tiles.length >= 2).toBe(true);
    expect(v.tiles.every((t) => t.left < 360 && t.left + TILE_SIZE > 0)).toBe(true);
  });
  test('URL tile OSM (Humanitarian, OSM France)', () => {
    expect(tileUrl(13, 6544, 4255)).toBe('https://a.tile.openstreetmap.fr/hot/13/6544/4255.png');
  });
});
