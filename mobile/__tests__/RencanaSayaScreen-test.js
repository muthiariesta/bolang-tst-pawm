// UI-10 Rencana Saya: daftar itinerary (detail dilengkapi per item), filter Semua/Draft/Selesai, kartu unggulan,
// draft belum disusun dari rencana, hapus, muat ulang saat itinerary berubah, keadaan tamu.
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import RencanaSayaScreen from '../src/screens/RencanaSayaScreen';
import { ROUTES } from '../src/navigation/routes';
import { notifyItinerariesChanged } from '../src/utils/appEvents';

const mockAuth = { isLoggedIn: true, isAdmin: false, withAuth: (fn, ...a) => fn('tok', ...a) };
const mockPlan = { selectedIds: [], placesById: {}, foods: [], count: 0 };
const mockToast = { show: jest.fn() };
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../src/context/PlanContext', () => ({ usePlan: () => mockPlan }));
jest.mock('../src/context/ToastContext', () => ({ useToast: () => mockToast }));
jest.mock('@react-navigation/native', () => {
  const { useEffect } = require('react');
  return { ...jest.requireActual('@react-navigation/native'), useFocusEffect: (cb) => useEffect(cb, [cb]) };
});
jest.mock('../src/services/ApiService', () => ({ getItineraries: jest.fn(), getItinerary: jest.fn(), deleteItinerary: jest.fn() }));
const Api = require('../src/services/ApiService');

const stop = (id, name) => ({ place_snapshot: { id, name } });
const detail = {
  a: { id: 'a', status: 'draft', start_date: '2099-12-01', days: 1, day_plans: [{ date: '2099-12-01', stops: [stop('gedung-sate', 'Gedung Sate'), stop('museum', 'Museum Geologi')] }] },
  b: { id: 'b', status: 'selesai', start_date: '2025-01-05', days: 2, day_plans: [{ date: '2025-01-05', stops: [stop('kawah', 'Kawah Putih')] }] },
  c: { id: 'c', status: 'draft', start_date: '2099-12-20', days: 1, day_plans: [{ date: '2099-12-20', stops: [stop('curug', 'Curug Dago')] }] },
};
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const nav = () => ({ navigate: jest.fn() });
const renderScreen = (navigation = nav()) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <RencanaSayaScreen navigation={navigation} />
    </SafeAreaProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(mockAuth, { isLoggedIn: true, isAdmin: false });
  Object.assign(mockPlan, { selectedIds: [], placesById: {}, foods: [], count: 0 });
  // ringkasan tanpa day_plans → layar melengkapi dengan GET /itineraries/{id}; 'c' gagal → ringkasan tetap tampil
  Api.getItineraries.mockResolvedValue([{ id: 'a', status: 'draft', start_date: '2099-12-01', days: 1 }, detail.b, { id: 'c', status: 'draft', start_date: '2099-12-20', days: 1 }]);
  Api.getItinerary.mockImplementation(async (tok, id) => {
    if (id === 'c') throw new Error('gagal');
    return detail[id];
  });
});

test('memuat daftar dan melengkapi detail; rencana terdekat jadi kartu unggulan', async () => {
  const navigation = nav();
  renderScreen(navigation);
  await waitFor(() => expect(screen.getByText('Rencana lainnya')).toBeTruthy());
  expect(Api.getItinerary).toHaveBeenCalledWith('tok', 'a');
  expect(Api.getItinerary).not.toHaveBeenCalledWith('tok', 'b'); // sudah punya day_plans
  expect(screen.getByText('Gedung Sate & Museum Geologi')).toBeTruthy(); // unggulan (terdekat)
  expect(screen.getByTestId('itinerary-b')).toBeTruthy();
  expect(screen.getByTestId('itinerary-c')).toBeTruthy();
  fireEvent.press(screen.getByTestId('itinerary-b'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.DETAIL_ITINERARY, { id: 'b', itinerary: expect.objectContaining({ id: 'b' }) });
});

test('filter Selesai dan Draft', async () => {
  renderScreen();
  await waitFor(() => expect(screen.getByTestId('itinerary-b')).toBeTruthy());
  fireEvent.press(screen.getByTestId('tab-selesai'));
  expect(screen.getByText('Kawah Putih')).toBeTruthy();
  expect(screen.queryByTestId('itinerary-c')).toBeNull();
  fireEvent.press(screen.getByTestId('tab-draft'));
  expect(screen.queryByText('Kawah Putih')).toBeNull();
  expect(screen.getByTestId('itinerary-c')).toBeTruthy();
});

test('hapus itinerary lewat ikon tempat sampah; gagal hapus memberi tahu', async () => {
  Api.deleteItinerary.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('Server mati'));
  renderScreen();
  await waitFor(() => expect(screen.getByTestId('itinerary-b-delete')).toBeTruthy());
  fireEvent.press(screen.getByTestId('itinerary-b-delete'));
  await act(async () => fireEvent.press(screen.getByTestId('btn-confirm-delete')));
  expect(Api.deleteItinerary).toHaveBeenCalledWith('tok', 'b');
  expect(screen.queryByTestId('itinerary-b')).toBeNull();
  expect(mockToast.show).toHaveBeenCalledWith(expect.objectContaining({ tone: 'remove', message: 'Itinerary dihapus' }));

  fireEvent.press(screen.getByTestId('itinerary-a-delete')); // kartu unggulan
  await act(async () => fireEvent.press(screen.getByTestId('btn-confirm-delete')));
  expect(mockToast.show).toHaveBeenCalledWith(expect.objectContaining({ tone: 'error', detail: 'Server mati' }));
});

test('draft belum disusun dari rencana tampil di atas dan membuka Buat Itinerary', async () => {
  Object.assign(mockPlan, { selectedIds: ['tebing'], placesById: { tebing: { id: 'tebing', name: 'Tebing Keraton' } }, foods: [{ id: 'xplore:1', name: 'Batagor' }], count: 2 });
  const navigation = nav();
  renderScreen(navigation);
  await waitFor(() => expect(screen.getByTestId('pending-draft')).toBeTruthy());
  expect(screen.getByText('2 dipilih · belum disusun')).toBeTruthy();
  fireEvent.press(screen.getByTestId('pending-draft'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.BUAT_ITINERARY);
});

test('daftar dimuat ulang saat layar lain mengubah itinerary', async () => {
  renderScreen();
  await waitFor(() => expect(screen.getByTestId('itinerary-b')).toBeTruthy());
  expect(Api.getItineraries).toHaveBeenCalledTimes(1);
  await act(async () => notifyItinerariesChanged());
  await waitFor(() => expect(Api.getItineraries).toHaveBeenCalledTimes(2));
});

test('belum ada itinerary: keadaan kosong; admin melihat tombol Buat template baru', async () => {
  mockAuth.isAdmin = true;
  Api.getItineraries.mockResolvedValue([]);
  renderScreen();
  await waitFor(() => expect(screen.getByText('Belum ada itinerary')).toBeTruthy());
  expect(screen.getByText('Buat template baru')).toBeTruthy();
});

test('gagal memuat: galat dengan coba lagi', async () => {
  Api.getItineraries.mockRejectedValueOnce(new Error('Server sedang tidak bisa dihubungi'));
  renderScreen();
  await waitFor(() => expect(screen.getByText(/Server sedang tidak bisa dihubungi/)).toBeTruthy());
});

test('tamu diminta masuk dan tidak memanggil API', () => {
  mockAuth.isLoggedIn = false;
  const navigation = nav();
  renderScreen(navigation);
  expect(screen.getByText('Masuk untuk melihat rencanamu')).toBeTruthy();
  fireEvent.press(screen.getByText('Masuk atau daftar'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.AUTH);
  expect(Api.getItineraries).not.toHaveBeenCalled();
});
