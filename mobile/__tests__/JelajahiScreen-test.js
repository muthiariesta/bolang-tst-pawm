import { render, screen, fireEvent, waitFor, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import JelajahiScreen from '../src/screens/JelajahiScreen';
import { ROUTES } from '../src/navigation/routes';

const mockPlan = { selected: [], isSelected: (id) => mockPlan.selected.includes(id), toggle: jest.fn(), isFoodSelected: () => false, toggleFood: jest.fn(), count: 0 };
const mockLocation = {
  isLive: true,
  origin: { lat: -6.9, lon: 107.4 },
  originLabel: 'posisimu',
  coords: { lat: -6.9, lon: 107.4 },
  distanceTo: (p) => (p && p.lat != null ? Math.round(Math.hypot(p.lat - -6.9, p.lon - 107.4) * 111000) : null),
};

jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ user: { name: 'Sari' } }) }));
jest.mock('../src/context/PlanContext', () => ({ usePlan: () => mockPlan }));
jest.mock('../src/context/DialogContext', () => ({ useDialog: () => ({ alert: jest.fn() }) }));
jest.mock('../src/context/ToastContext', () => ({ useToast: () => ({ show: jest.fn() }), planToast: () => ({}) }));
jest.mock('../src/context/LocationContext', () => ({ useLocation: () => mockLocation }));
jest.mock('../src/services/ApiService', () => ({
  getPlaces: jest.fn(async () => ({
    items: [
      { id: 'curug-malela', name: 'Curug Malela', category: 'air-terjun', outdoor: true, lat: -6.9, lon: 107.4 },
      { id: 'museum-geologi', name: 'Museum Geologi', category: 'museum', outdoor: false, lat: -6.9, lon: 107.62 },
      { id: 'situ-patenggang', name: 'Situ Patenggang', category: 'danau', outdoor: true, lat: -7.16, lon: 107.36 },
    ],
    total: 3,
  })),
  getEvents: jest.fn(async () => [
    { id: 'evt1', title: 'Pertunjukan Angklung', date: new Date().toISOString().slice(0, 10), summary: 'Angklung dan tari', place_id: 'museum-geologi', location_text: 'Saung Angklung Udjo' },
  ]),
  getNearbyFood: jest.fn(async () => [{ id: 21, name: 'Pasar Cihapit', cuisine: 'Makanan berat', distance_m: 811, open_now: true, closes_at: '16:00', lat: -6.9, lon: 107.41 }]),
}));

jest.setTimeout(30000);

const navigation = { navigate: jest.fn() };
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const renderScreen = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <JelajahiScreen navigation={navigation} />
    </SafeAreaProvider>,
  );

beforeEach(() => navigation.navigate.mockClear());

const has = (text) => screen.queryAllByText(text).length > 0;

test('judul Jelajahi lalu sapaan Halo, <nama> dan cara menambah tempat', async () => {
  renderScreen();
  await waitFor(() => expect(has('Pasar Cihapit')).toBe(true));
  expect(screen.getByText('Jelajahi')).toBeTruthy();
  expect(screen.getByText('Halo, Sari')).toBeTruthy();
  expect(screen.getByText('Ketuk tempat untuk melihat detail dan menambahkannya ke rencana.')).toBeTruthy();
  expect(screen.queryByText(/Bandung Raya|jarak dari posisimu|Selamat/)).toBeNull();
});

test('carousel "Paling dekat denganmu" berisi tempat & kuliner terdekat lebih dulu', async () => {
  renderScreen();
  await waitFor(() => expect(screen.getByTestId('nearest-rail')).toBeTruthy());
  const rail = within(screen.getByTestId('nearest-rail'));
  const names = rail.getAllByText(/Curug Malela|Pasar Cihapit|Museum Geologi|Situ Patenggang/).map((n) => n.props.children);
  expect(names[0]).toBe('Curug Malela'); // 0 m dari posisi pengguna
  expect(names[1]).toBe('Pasar Cihapit'); // ~1.1 km
  expect(screen.getByText('Paling dekat denganmu')).toBeTruthy();
  expect(screen.getByText('Jelajahi semua')).toBeTruthy();
});

test('tempat dan kuliner tampil dalam satu daftar dengan chip Kuliner', async () => {
  renderScreen();
  await waitFor(() => expect(has('Pasar Cihapit')).toBe(true));
  expect(has('Curug Malela')).toBe(true);
  expect(has('Museum Geologi')).toBe(true);

  fireEvent.press(screen.getByTestId('chip-__kuliner'));
  await waitFor(() => expect(has('Curug Malela')).toBe(false));
  expect(has('Pasar Cihapit')).toBe(true);
  expect(screen.queryByTestId('nearest-rail')).toBeNull(); // carousel disembunyikan saat memfilter
  expect(screen.queryByText(/\d+ (kuliner|hasil)$/)).toBeNull();
});

test('Jelajahi meminta kuliner se-Bandung Raya (15 km, 20 item)', async () => {
  const { getNearbyFood } = require('../src/services/ApiService');
  renderScreen();
  await waitFor(() => expect(getNearbyFood).toHaveBeenCalled());
  expect(getNearbyFood.mock.calls[0].slice(2)).toEqual([15000, 20]);
});

test('jarak dihitung dari posisi pengguna, bukan dari server', async () => {
  renderScreen();
  await waitFor(() => expect(has('Pasar Cihapit')).toBe(true));
  // kuliner berjarak ~1.1 km dari posisi pengguna, bukan 811 m dari Alun-Alun
  expect(screen.getAllByText(/1\.1 km · Buka s\.d\. 16\.00/).length).toBeGreaterThan(0);
  expect(screen.queryByText(/811 m/)).toBeNull();
});

test('revisi: kartu tanpa tombol +, menambah ke rencana lewat halaman Detail', async () => {
  renderScreen();
  await waitFor(() => expect(has('Curug Malela')).toBe(true));
  expect(screen.queryAllByLabelText('Tambah Curug Malela ke rencana')).toHaveLength(0);
  expect(screen.queryAllByLabelText('Tambah Pasar Cihapit ke rencana')).toHaveLength(0);
});

test('petunjuk ringkas ke Template membuka tab Template', async () => {
  renderScreen();
  await waitFor(() => expect(has('Curug Malela')).toBe(true));
  expect(screen.getByText('Belum tahu mau ke mana?')).toBeTruthy();
  fireEvent.press(screen.getByTestId('template-hint'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.TEMPLATE);
});

test('kartu kuliner membuka halaman Detail Kuliner', async () => {
  renderScreen();
  await waitFor(() => expect(has('Pasar Cihapit')).toBe(true));
  fireEvent.press(screen.getAllByTestId('food-21')[0]);
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.DETAIL_KULINER, { food: expect.objectContaining({ id: 21 }) });
});

test('pop-up filter: indoor/outdoor, ada tombol tutup, pilihan dipakai setelah Tampilkan', async () => {
  renderScreen();
  await waitFor(() => expect(has('Situ Patenggang')).toBe(true));
  fireEvent.press(screen.getByTestId('btn-filter'));
  expect(screen.getByTestId('filter-modal')).toBeTruthy();
  expect(screen.getByTestId('modal-close')).toBeTruthy();
  expect(screen.getByTestId('filter-semua')).toBeTruthy();
  expect(screen.getByTestId('filter-outdoor')).toBeTruthy();

  fireEvent.press(screen.getByTestId('filter-indoor'));
  fireEvent.press(screen.getByTestId('btn-filter-apply'));
  await waitFor(() => expect(has('Curug Malela')).toBe(false));
  expect(has('Situ Patenggang')).toBe(false);
  expect(has('Museum Geologi')).toBe(true);
});

test('lonceng membuka carousel pengumuman, lalu detail acara dengan tombol kembali', async () => {
  renderScreen();
  await waitFor(() => expect(has('Curug Malela')).toBe(true));
  fireEvent.press(screen.getByTestId('btn-bell'));
  await waitFor(() => expect(screen.getByTestId('ann-carousel')).toBeTruthy());
  expect(screen.getByTestId('ann-close')).toBeTruthy();

  fireEvent.press(screen.getByTestId('btn-ann-evt1'));
  await waitFor(() => expect(screen.getByTestId('event-modal')).toBeTruthy());
  fireEvent.press(screen.getByTestId('btn-event-back'));
  await waitFor(() => expect(screen.getByTestId('ann-carousel')).toBeTruthy());
});

