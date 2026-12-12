// UI agen · Riwayat: GET /agent/bookings?status=riwayat, tab Selesai/Ditolak, dikelompokkan per bulan (terbaru di atas).
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AgenRiwayatScreen from '../src/screens/AgenRiwayatScreen';
import { ROUTES } from '../src/navigation/routes';
import { notifyOrdersChanged } from '../src/utils/appEvents';

jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ withAuth: (fn, ...a) => fn('tok', ...a) }) }));
jest.mock('../src/services/ApiService', () => ({ getAgentOrders: jest.fn() }));
const Api = require('../src/services/ApiService');

const order = (id, status, start_date, name) => ({ id, status, start_date, people: 2, traveler: { name }, itinerary: { start_date, days: 1 } });
const orders = [
  order('o1', 'selesai', '2026-10-04', 'Nadia'),
  order('o2', 'selesai', '2026-11-20', 'Raka'),
  order('o3', 'selesai', '2026-11-02', 'Sinta'),
  order('o4', 'ditolak', '2026-09-15', 'Bima'),
];
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const nav = () => {
  const listeners = {};
  return { navigate: jest.fn(), addListener: jest.fn((ev, cb) => { listeners[ev] = cb; return () => {}; }), listeners };
};
const renderScreen = (navigation) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AgenRiwayatScreen navigation={navigation} />
    </SafeAreaProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  Api.getAgentOrders.mockResolvedValue(orders);
});

test('meminta status riwayat dan mengelompokkan pesanan selesai per bulan, terbaru di atas', async () => {
  const navigation = nav();
  renderScreen(navigation);
  await waitFor(() => expect(screen.getByText('November 2026')).toBeTruthy());
  expect(Api.getAgentOrders).toHaveBeenCalledWith('tok', { status: 'riwayat' });
  expect(screen.getByText('Selesai (3)')).toBeTruthy();
  expect(screen.getByText('Ditolak (1)')).toBeTruthy();
  const ids = screen.getAllByTestId(/^order-/).map((n) => n.props.testID);
  expect(ids).toEqual(['order-o2', 'order-o3', 'order-o1']);
  expect(screen.getByText('Oktober 2026')).toBeTruthy();
  fireEvent.press(screen.getByTestId('order-o3'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.AGEN_DETAIL_PESANAN, { id: 'o3', order: expect.objectContaining({ id: 'o3' }) });
});

test('tab Ditolak hanya menampilkan pesanan yang ditolak', async () => {
  renderScreen(nav());
  await waitFor(() => expect(screen.getByTestId('order-o1')).toBeTruthy());
  fireEvent.press(screen.getByTestId('linetab-ditolak'));
  expect(screen.getByTestId('order-o4')).toBeTruthy();
  expect(screen.queryByTestId('order-o1')).toBeNull();
  expect(screen.getByText('September 2026')).toBeTruthy();
});

test('keadaan kosong per tab', async () => {
  Api.getAgentOrders.mockResolvedValue([order('o1', 'selesai', '2026-10-04', 'Nadia')]);
  renderScreen(nav());
  await waitFor(() => expect(screen.getByTestId('order-o1')).toBeTruthy());
  fireEvent.press(screen.getByTestId('linetab-ditolak'));
  expect(screen.getByText('Belum ada pesanan ditolak')).toBeTruthy();
});

test('dimuat ulang saat pesanan berubah dan saat layar difokuskan', async () => {
  const navigation = nav();
  renderScreen(navigation);
  await waitFor(() => expect(Api.getAgentOrders).toHaveBeenCalledTimes(1));
  await act(async () => notifyOrdersChanged());
  await waitFor(() => expect(Api.getAgentOrders).toHaveBeenCalledTimes(2));
  await act(async () => navigation.listeners.focus());
  await waitFor(() => expect(Api.getAgentOrders).toHaveBeenCalledTimes(3));
});

test('gagal memuat menampilkan galat', async () => {
  Api.getAgentOrders.mockRejectedValue(new Error('Server sedang tidak bisa dihubungi'));
  renderScreen(nav());
  await waitFor(() => expect(screen.getByText(/Server sedang tidak bisa dihubungi/)).toBeTruthy());
});
