// Usulan pengganti saat hujan: selain tempat ruang tertutup, ada kuliner Bandung Xplore yang beratap (rain_friendly)
// dan buka di hari itu. Memilih kuliner → tempat yang diganti keluar dari rencana, kuliner di posisi yang sama.
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import UsulanPenggantiScreen from '../src/screens/UsulanPenggantiScreen';
import { ROUTES } from '../src/navigation/routes';

const snap = (id, name, lat, lon, outdoor) => ({ id, name, lat, lon, outdoor });
const itinerary = {
  id: 'it1',
  start_date: '2026-12-14', // Senin
  days: 1,
  travel_mode: 'mobil',
  start_point: { lat: -6.92, lon: 107.61 },
  order: ['museum', 'tebing', 'gedung'],
  meals: [{ id: 'm1', xplore_id: 30, date: '2026-12-14', after_place_id: 'tebing', visit_min: 40 }],
  day_plans: [
    {
      date: '2026-12-14',
      stops: [
        { place_snapshot: snap('museum', 'Museum Geologi', -6.9, 107.62, false), start_time: '08:30', departure_time: '10:00' },
        { place_snapshot: snap('tebing', 'Tebing Keraton', -6.83, 107.66, true), start_time: '11:00', departure_time: '13:00' },
        { place_snapshot: { id: 'xplore:30', name: 'Warung', source: 'bandung-xplore' }, start_time: '13:10', departure_time: '13:50' },
        { place_snapshot: snap('gedung', 'Gedung Sate', -6.902, 107.618, false), start_time: '14:10', departure_time: '15:00' },
      ],
    },
  ],
};
const warning = { place_id: 'tebing', alternatives: [] };

jest.mock('../src/services/ApiService', () => ({
  getPlaces: jest.fn(async () => ({ items: [{ id: 'museum', name: 'Museum Geologi', lat: -6.9, lon: 107.62, outdoor: false }, { id: 'taman-film', name: 'Taman Film', lat: -6.84, lon: 107.65, outdoor: false }] })),
  getNearbyFood: jest.fn(async () => [
    { id: 41, name: 'Kopi Beratap', lat: -6.835, lon: 107.655 },
    { id: 42, name: 'Sate Terbuka', lat: -6.836, lon: 107.656 },
    { id: 43, name: 'Libur Senin', lat: -6.837, lon: 107.657 },
    { id: 30, name: 'Warung', lat: -6.838, lon: 107.658 },
  ]),
  getFoodDetail: jest.fn(async (id) => ({
    41: { id: 41, rain_friendly: true, open_time: '08:00', close_time: '22:00', closed_days: [], avg_visit_minutes: 50 },
    42: { id: 42, rain_friendly: false, open_time: '08:00', close_time: '22:00', closed_days: [] },
    43: { id: 43, rain_friendly: true, open_time: '08:00', close_time: '22:00', closed_days: [0] },
  }[id])),
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const renderSheet = (navigation) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <UsulanPenggantiScreen navigation={navigation} route={{ params: { itinerary, warning } }} />
    </SafeAreaProvider>,
  );

test('kuliner beratap yang buka hari itu ikut diusulkan; yang terbuka, tutup, atau sudah ada tidak', async () => {
  renderSheet({ replace: jest.fn(), goBack: jest.fn() });
  await waitFor(() => expect(screen.getByTestId('alt-food-41')).toBeTruthy());
  expect(screen.getByText('Kuliner nyaman saat hujan')).toBeTruthy();
  expect(screen.getByTestId('alt-taman-film')).toBeTruthy();
  expect(screen.queryByTestId('alt-food-42')).toBeNull(); // rain_friendly false
  expect(screen.queryByTestId('alt-food-43')).toBeNull(); // tutup hari Senin
  expect(screen.queryByTestId('alt-food-30')).toBeNull(); // sudah ada di rencana
});

test('pilih kuliner: tempat yang diganti keluar, kuliner setelah stop sebelumnya, kuliner lama ikut pindah', async () => {
  const navigation = { replace: jest.fn(), goBack: jest.fn() };
  renderSheet(navigation);
  await waitFor(() => expect(screen.getByTestId('alt-food-41')).toBeTruthy());
  fireEvent.press(screen.getByTestId('alt-food-41'));
  fireEvent.press(screen.getByTestId('btn-ganti'));
  expect(navigation.replace).toHaveBeenCalledWith(ROUTES.MENYUSUN, expect.objectContaining({
    payload: expect.objectContaining({ place_ids: ['museum', 'gedung'] }),
    replacesId: 'it1',
    foods: [
      { xplore_id: 41, date: '2026-12-14', after_place_id: 'museum', visit_min: 50 },
      { xplore_id: 30, date: '2026-12-14', after_place_id: 'museum', visit_min: 40 },
    ],
  }));
});

test('pilih tempat ruang tertutup tetap seperti sebelumnya', async () => {
  const navigation = { replace: jest.fn(), goBack: jest.fn() };
  renderSheet(navigation);
  await waitFor(() => expect(screen.getByTestId('alt-taman-film')).toBeTruthy());
  fireEvent.press(screen.getByTestId('alt-taman-film'));
  fireEvent.press(screen.getByTestId('btn-ganti'));
  const args = navigation.replace.mock.calls[0][1];
  expect(args.payload.place_ids).toEqual(['museum', 'taman-film', 'gedung']);
  expect(args.foods).toEqual([{ xplore_id: 30, date: '2026-12-14', after_place_id: 'taman-film', visit_min: 40 }]);
});