// UI-09 Detail Rencana: timeline per hari, tidak terjadwal, peringatan hujan → Usulan Pengganti, ubah urutan & kunci,
// tandai selesai, bagikan template, tambah tempat, hapus, segarkan jadwal, tab Tempat/Cuaca/Peta.
import { Share } from 'react-native';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import DetailItineraryScreen from '../src/screens/DetailItineraryScreen';
import { ROUTES } from '../src/navigation/routes';

const mockToast = { show: jest.fn() };
const mockDialog = { alert: jest.fn() };
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ withAuth: (fn, ...a) => fn('tok', ...a) }) }));
jest.mock('../src/context/ToastContext', () => ({ useToast: () => mockToast, planToast: () => ({}) }));
jest.mock('../src/context/DialogContext', () => ({ useDialog: () => mockDialog }));
jest.mock('../src/components/AgentOrderSection', () => () => null); // diuji di agentScreens-test
jest.mock('../src/components/InteractiveMap', () => (props) => {
  const { Text } = require('react-native');
  return <Text testID="map">{`${props.title}: ${props.markers.length} titik`}</Text>;
});
jest.mock('../src/services/ApiService', () => ({
  getItinerary: jest.fn(),
  updateItinerary: jest.fn(),
  shareItinerary: jest.fn(async () => ({ id: 'tpl1' })),
  deleteItinerary: jest.fn(async () => null),
  addPlaceToItinerary: jest.fn(),
  getPlaces: jest.fn(async () => ({ items: [{ id: 'gedung-sate', name: 'Gedung Sate', category: 'situs_sejarah' }, { id: 'curug-dago', name: 'Curug Dago', category: 'curug' }] })),
}));
const Api = require('../src/services/ApiService');

const stop = (id, name, start, depart, outdoor = false, extra = {}) => ({ place_snapshot: { id, name, outdoor, lat: -6.9, lon: 107.6 }, arrival_time: start, start_time: start, departure_time: depart, visit_min: 60, ...extra });
const base = () => ({
  id: 'it1',
  status: 'draft',
  start_date: '2099-11-29',
  days: 2,
  travel_mode: 'mobil',
  start_point: { lat: -6.92, lon: 107.61 },
  order: ['tebing', 'museum', 'kawah'],
  day_plans: [
    {
      date: '2099-11-29',
      weather: { precipitation_probability: 85, temp_min: 19, temp_max: 26 },
      warnings: [{ code: 'RAIN_RISK', place_id: 'tebing', alternatives: [{ place_id: 'museum', name: 'Museum Geologi', distance_km: 3 }] }],
      legs: [{ distance_m: 5000, duration_s: 900 }],
      stops: [stop('tebing', 'Tebing Keraton', '08:30', '10:00', true), stop('museum', 'Museum Geologi', '10:30', '12:00')],
    },
    { date: '2099-11-30', weather: { precipitation_probability: 10, temp_min: 18, temp_max: 28 }, legs: [], stops: [stop('kawah', 'Kawah Putih', '09:00', '11:00', true)] },
  ],
  unscheduled: [{ place_id: 'curug-malela', name: 'Curug Malela', reason: 'DAY_LIMIT_EXCEEDED' }],
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const nav = () => ({ navigate: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => () => {}) });
const renderScreen = (navigation, itinerary = base()) => {
  Api.getItinerary.mockResolvedValue(itinerary);
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DetailItineraryScreen navigation={navigation} route={{ params: { id: 'it1', itinerary } }} />
    </SafeAreaProvider>,
  );
};

beforeEach(() => jest.clearAllMocks());

test('timeline per hari, tidak terjadwal beserta alasan, dan peringatan hujan membuka Usulan Pengganti', async () => {
  const navigation = nav();
  renderScreen(navigation);
  await waitFor(() => expect(Api.getItinerary).toHaveBeenCalledWith('tok', 'it1'));
  expect(screen.getByText('Hari 1')).toBeTruthy();
  expect(screen.getByText('Hari 2')).toBeTruthy();
  expect(screen.getAllByText(/Tebing Keraton/).length).toBeGreaterThan(0);
  expect(screen.getByText('Tidak terjadwal (1)')).toBeTruthy();
  expect(screen.getByText('Tak muat di hari mana pun: melebihi batas jam per hari')).toBeTruthy();
  fireEvent.press(screen.getByTestId('rain-alert'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.USULAN_PENGGANTI, expect.objectContaining({ warning: expect.objectContaining({ place_id: 'tebing' }) }));
});

test('ketuk stop membuka Detail Tempat', async () => {
  const navigation = nav();
  renderScreen(navigation);
  fireEvent.press(screen.getByLabelText(/Stop 2, Museum Geologi/));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.DETAIL_TEMPAT, { placeId: 'museum' });
});

test('ubah urutan: kunci stop lalu simpan mengirim order + locked', async () => {
  const saved = { ...base(), day_plans: base().day_plans.map((d) => ({ ...d })) };
  Api.updateItinerary.mockResolvedValue(saved);
  renderScreen(nav());
  fireEvent.press(screen.getByText('Ubah urutan'));
  fireEvent.press(screen.getAllByTestId('lock-0')[0]);
  await act(async () => fireEvent.press(screen.getByText('Simpan urutan')));
  expect(Api.updateItinerary).toHaveBeenCalledWith('tok', 'it1', { order: ['tebing', 'museum', 'kawah'], locked: ['tebing'] });
  expect(screen.queryByText('Simpan urutan')).toBeNull();
});

test('ubah urutan bisa dibatalkan; gagal simpan menampilkan dialog', async () => {
  Api.updateItinerary.mockRejectedValueOnce(new Error('Urutan tidak valid'));
  renderScreen(nav());
  fireEvent.press(screen.getByText('Ubah urutan'));
  await act(async () => fireEvent.press(screen.getByText('Simpan urutan')));
  expect(mockDialog.alert).toHaveBeenCalledWith('Gagal', 'Urutan tidak valid', undefined, expect.any(Object));
  fireEvent.press(screen.getByText('Batal'));
  expect(screen.getByText('Tandai selesai')).toBeTruthy();
});

test('tandai selesai lewat pop-up konfirmasi', async () => {
  Api.updateItinerary.mockResolvedValue({ ...base(), status: 'selesai' });
  renderScreen(nav());
  fireEvent.press(screen.getByText('Tandai selesai'));
  expect(screen.getByText('Perjalanan ini sudah selesai?')).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByTestId('btn-confirm-done')));
  expect(Api.updateItinerary).toHaveBeenCalledWith('tok', 'it1', { status: 'selesai' });
  expect(mockToast.show).toHaveBeenCalledWith(expect.objectContaining({ message: 'Itinerary ditandai selesai' }));
  expect(screen.getByText('Bagikan template')).toBeTruthy();
});

test('rencana selesai dibagikan sebagai template, lalu bisa membuka tab Template', async () => {
  const navigation = nav();
  renderScreen(navigation, { ...base(), status: 'selesai' });
  await act(async () => fireEvent.press(screen.getByText('Bagikan template')));
  expect(Api.shareItinerary).toHaveBeenCalledWith('tok', 'it1');
  const [title, , buttons] = mockDialog.alert.mock.calls[0];
  expect(title).toBe('Dibagikan');
  buttons.find((b) => b.text === 'Lihat Template').onPress();
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.MAIN, { screen: ROUTES.TEMPLATE });
});

test('tambah tempat dari katalog; tempat yang tidak muat diberi tahu', async () => {
  Api.addPlaceToItinerary.mockResolvedValue({ ...base(), unscheduled: [...base().unscheduled, { place_id: 'gedung-sate', name: 'Gedung Sate', reason: 'DAY_LIMIT_EXCEEDED' }] });
  renderScreen(nav());
  fireEvent.press(screen.getAllByTestId('btn-add-place')[0]);
  await waitFor(() => expect(screen.getByTestId('add-place-gedung-sate')).toBeTruthy());
  await act(async () => fireEvent.press(screen.getByTestId('add-place-gedung-sate')));
  expect(Api.addPlaceToItinerary).toHaveBeenCalledWith('tok', 'it1', { place_id: 'gedung-sate' });
  expect(mockToast.show).toHaveBeenCalledWith(expect.objectContaining({ message: 'Gedung Sate ditambahkan', detail: expect.stringContaining('Tidak terjadwal') }));
});

test('hapus rencana lewat pop-up lalu kembali; gagal hapus memberi tahu', async () => {
  const navigation = nav();
  renderScreen(navigation);
  fireEvent.press(screen.getByLabelText('Hapus itinerary'));
  await act(async () => fireEvent.press(screen.getByTestId('btn-confirm-delete')));
  expect(Api.deleteItinerary).toHaveBeenCalledWith('tok', 'it1');
  expect(navigation.goBack).toHaveBeenCalled();
  Api.deleteItinerary.mockRejectedValueOnce(new Error('Server mati'));
  const nav2 = nav();
  screen.unmount();
  renderScreen(nav2);
  fireEvent.press(screen.getByLabelText('Hapus itinerary'));
  await act(async () => fireEvent.press(screen.getByTestId('btn-confirm-delete')));
  expect(mockToast.show).toHaveBeenCalledWith(expect.objectContaining({ message: 'Gagal menghapus itinerary' }));
  expect(nav2.goBack).not.toHaveBeenCalled();
});

test('data katalog berubah (needs_refresh): Segarkan jadwal menghitung ulang dengan urutan yang sama', async () => {
  Api.updateItinerary.mockResolvedValue({ ...base(), needs_refresh: false });
  renderScreen(nav(), { ...base(), needs_refresh: true });
  await act(async () => fireEvent.press(screen.getByText('Segarkan jadwal')));
  expect(Api.updateItinerary).toHaveBeenCalledWith('tok', 'it1', { order: ['tebing', 'museum', 'kawah'], locked: [] });
});

test('tab Tempat, Cuaca (pilih hari), dan Peta (pilih hari); ringkasan bisa dibagikan', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({});
  renderScreen(nav());
  fireEvent.press(screen.getByTestId('tab-tempat'));
  expect(screen.getByText('1. Tebing Keraton')).toBeTruthy();
  fireEvent.press(screen.getByTestId('tab-cuaca'));
  fireEvent.press(screen.getByTestId('day-1'));
  fireEvent.press(screen.getByTestId('tab-peta'));
  expect(screen.getByTestId('map')).toHaveTextContent('Rute hari 1: 3 titik');
  fireEvent.press(screen.getByTestId('day-1'));
  expect(screen.getByTestId('map')).toHaveTextContent('Rute hari 2: 2 titik');
  fireEvent.press(screen.getByLabelText('Bagikan ringkasan'));
  expect(share).toHaveBeenCalledWith({ message: expect.stringContaining('Hari 1') });
  share.mockRestore();
});

test('belum ada data dan gagal dimuat: keadaan galat dengan coba lagi', async () => {
  Api.getItinerary.mockRejectedValue(Object.assign(new Error('Server sedang tidak bisa dihubungi'), { code: 'SERVER_DOWN' }));
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DetailItineraryScreen navigation={nav()} route={{ params: { id: 'it1' } }} />
    </SafeAreaProvider>,
  );
  await waitFor(() => expect(screen.getByText(/Server sedang tidak bisa dihubungi/)).toBeTruthy());
});
