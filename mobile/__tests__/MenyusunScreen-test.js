// UI-08 Menyusun itinerary: POST /itineraries, tempat makan dari rencana dikirim satu per satu (POST /meals),
// rencana dikosongkan, lalu tumpukan diganti dengan [Rencana Saya, Detail Rencana]. Gagal → Coba lagi / Ubah rencana.
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import MenyusunScreen from '../src/screens/MenyusunScreen';
import { ROUTES } from '../src/navigation/routes';

const mockPlan = { clear: jest.fn() };
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ withAuth: (fn, ...a) => fn('tok', ...a) }) }));
jest.mock('../src/context/PlanContext', () => ({ usePlan: () => mockPlan }));
jest.mock('../src/components/Illustration', () => () => null);
jest.mock('../src/services/ApiService', () => ({
  createItinerary: jest.fn(),
  addMeal: jest.fn(),
  getFoodDetail: jest.fn(async () => null),
}));
const Api = require('../src/services/ApiService');

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const payload = { place_ids: ['gedung-sate', 'museum-geologi', 'tebing-keraton'], start_date: '2099-11-29', days: 2, day_start: '08:00', max_hours: 9 };
const created = { id: 'it9', start_date: '2099-11-29', days: 2, day_plans: [{ date: '2099-11-29', stops: [{ place_id: 'gedung-sate', departure_time: '11:30' }] }] };
const nav = () => ({ dispatch: jest.fn(), goBack: jest.fn() });
const renderScreen = (navigation, params = {}) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <MenyusunScreen navigation={navigation} route={{ params: { payload, ...params } }} />
    </SafeAreaProvider>,
  );

beforeEach(() => jest.clearAllMocks());

test('berhasil: rencana dikosongkan dan tumpukan diganti dengan Detail Rencana yang baru', async () => {
  Api.createItinerary.mockResolvedValue(created);
  const navigation = nav();
  renderScreen(navigation);
  expect(screen.getByText('Menyusun itinerary Anda')).toBeTruthy();
  expect(screen.getByText('Mengurutkan 3 tempat ke dalam 2 hari')).toBeTruthy();
  expect(Api.createItinerary).toHaveBeenCalledWith('tok', payload, expect.objectContaining({ signal: expect.any(Object) }));
  await waitFor(() => expect(navigation.dispatch).toHaveBeenCalled(), { timeout: 2000 });
  expect(mockPlan.clear).toHaveBeenCalled();
  expect(Api.addMeal).not.toHaveBeenCalled();
  const action = navigation.dispatch.mock.calls[0][0];
  expect(action.type).toBe('RESET');
  expect(action.payload.routes.map((r) => r.name)).toEqual([ROUTES.MAIN, ROUTES.DETAIL_ITINERARY]);
  expect(action.payload.routes[1].params).toEqual({ id: 'it9', itinerary: created });
});

test('keepSelection (hasil Ganti stop) tidak mengosongkan rencana; placeCount dipakai untuk teks', async () => {
  Api.createItinerary.mockResolvedValue(created);
  const navigation = nav();
  renderScreen(navigation, { keepSelection: true, placeCount: 5 });
  expect(screen.getByText('Mengurutkan 5 tempat ke dalam 2 hari')).toBeTruthy();
  await waitFor(() => expect(navigation.dispatch).toHaveBeenCalled(), { timeout: 2000 });
  expect(mockPlan.clear).not.toHaveBeenCalled();
});

test('tempat makan dikirim berurutan; yang gagal dilewati tanpa membatalkan itinerary', async () => {
  Api.createItinerary.mockResolvedValue(created);
  const withMeal = { ...created, meals: 1 };
  Api.addMeal.mockResolvedValueOnce(withMeal).mockRejectedValueOnce(new Error('Xplore mati'));
  const navigation = nav();
  renderScreen(navigation, {
    foods: [
      { id: 'xplore:12', name: 'Batagor Kingsley' },
      { xplore_id: 34, name: 'Mie Kocok', date: '2099-11-30', after_place_id: 'tebing-keraton', visit_min: 45 },
    ],
  });
  await waitFor(() => expect(navigation.dispatch).toHaveBeenCalled(), { timeout: 2000 });
  expect(Api.getFoodDetail).toHaveBeenCalledTimes(1); // yang sudah punya tanggal tidak perlu detail
  expect(Api.getFoodDetail).toHaveBeenCalledWith('xplore:12');
  expect(Api.addMeal).toHaveBeenCalledTimes(2);
  expect(Api.addMeal.mock.calls[0]).toEqual(['tok', 'it9', expect.objectContaining({ xplore_id: 12 })]);
  expect(Api.addMeal.mock.calls[1]).toEqual(['tok', 'it9', { xplore_id: 34, date: '2099-11-30', after_place_id: 'tebing-keraton', visit_min: 45 }]);
  expect(navigation.dispatch.mock.calls[0][0].payload.routes[1].params.itinerary).toBe(withMeal);
});

test('gagal menyusun: pesan galat, Coba lagi mengulang permintaan, Ubah rencana kembali', async () => {
  Api.createItinerary.mockRejectedValueOnce(new Error('Tanggal mulai sudah lewat')).mockResolvedValueOnce(created);
  const navigation = nav();
  renderScreen(navigation);
  await waitFor(() => expect(screen.getByText('Itinerary belum tersusun')).toBeTruthy());
  expect(screen.getByText('Tanggal mulai sudah lewat')).toBeTruthy();
  fireEvent.press(screen.getByText('Ubah rencana'));
  expect(navigation.goBack).toHaveBeenCalled();
  await act(async () => fireEvent.press(screen.getByText('Coba lagi')));
  expect(Api.createItinerary).toHaveBeenCalledTimes(2);
  await waitFor(() => expect(navigation.dispatch).toHaveBeenCalled(), { timeout: 2000 });
});

test('permintaan dibatalkan (CANCELLED) tidak menampilkan galat; Batalkan kembali ke layar sebelumnya', async () => {
  Api.createItinerary.mockRejectedValue(Object.assign(new Error('dibatalkan'), { code: 'CANCELLED' }));
  const navigation = nav();
  renderScreen(navigation);
  await act(async () => {});
  expect(screen.queryByText('Itinerary belum tersusun')).toBeNull();
  fireEvent.press(screen.getByText('Batalkan'));
  expect(navigation.goBack).toHaveBeenCalled();
});

test('keluar dari layar membatalkan permintaan yang sedang berjalan', () => {
  let signal;
  Api.createItinerary.mockImplementation((tok, p, opts) => {
    signal = opts.signal;
    return new Promise(() => {});
  });
  const { unmount } = renderScreen(nav());
  expect(signal.aborted).toBe(false);
  unmount();
  expect(signal.aborted).toBe(true);
});
