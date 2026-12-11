import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import BuatItineraryScreen from '../src/screens/BuatItineraryScreen';

const mockLocation = { isLive: false, coords: null, ask: jest.fn(async () => 'granted'), distanceTo: () => 0 };
const mockToast = { show: jest.fn() };
jest.mock('expo-location', () => ({ getCurrentPositionAsync: jest.fn(async () => ({ coords: { latitude: -6.8915, longitude: 107.6107 } })), Accuracy: { Balanced: 3 } }));
jest.mock('../src/context/LocationContext', () => ({ useLocation: () => mockLocation }));
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ isLoggedIn: true, user: { name: 'Sari' }, isAdmin: false }) }));
jest.mock('../src/context/DialogContext', () => ({ useDialog: () => ({ alert: jest.fn() }) }));
jest.mock('../src/context/ToastContext', () => ({ useToast: () => mockToast, planToast: () => ({}) }));
const mockPlan = { selectedIds: [], placesById: {}, foods: [], count: 0, replace: jest.fn(), remove: jest.fn(), removeFood: jest.fn() };
jest.mock('../src/context/PlanContext', () => ({ usePlan: () => mockPlan }));
jest.mock('../src/services/ApiService', () => ({ getPlaces: jest.fn(async () => ({ items: [] })), getAgents: jest.fn(async () => []), getFoodDetail: jest.fn(async () => ({ id: 25, avg_visit_minutes: 90, lat: -6.916, lon: 107.6093 })) }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const renderScreen = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <BuatItineraryScreen navigation={{ navigate: jest.fn(), goBack: jest.fn() }} route={{ params: {} }} />
    </SafeAreaProvider>,
  );

test('Titik awal → Posisi saya: minta izin, ambil GPS, lalu jadi titik awal', async () => {
  renderScreen();
  fireEvent.press(screen.getByTestId('field-start'));
  await waitFor(() => expect(screen.getByTestId('start-my-location')).toBeTruthy());
  await act(async () => fireEvent.press(screen.getByTestId('start-my-location')));
  expect(mockLocation.ask).toHaveBeenCalledWith('titik');
  expect(Location.getCurrentPositionAsync).toHaveBeenCalled();
  await waitFor(() => expect(screen.getByTestId('field-start')).toHaveTextContent(/Posisi saya/));
});

test('izin lokasi ditolak: titik awal tidak berubah', async () => {
  mockLocation.ask.mockResolvedValueOnce('denied');
  Location.getCurrentPositionAsync.mockClear();
  renderScreen();
  fireEvent.press(screen.getByTestId('field-start'));
  await act(async () => fireEvent.press(screen.getByTestId('start-my-location')));
  expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
  expect(screen.getByTestId('field-start')).toHaveTextContent(/Alun-Alun Bandung/);
});

test('tempat makan ikut perkiraan durasi: lama kunjungan dari avg_visit_minutes', async () => {
  const { estimatePlan } = require('../src/utils/itinerary');
  mockPlan.selectedIds = ['gedung-sate'];
  mockPlan.placesById = { 'gedung-sate': { id: 'gedung-sate', name: 'Gedung Sate', lat: -6.9025, lon: 107.6188, default_visit_min: 60 } };
  mockPlan.foods = [{ id: 25, name: 'Braga Culinary Night', cuisine: 'Sentra kuliner' }];
  renderScreen();
  await waitFor(() => expect(screen.getByText('Sentra kuliner · ± 90 mnt')).toBeTruthy());
  // 60 menit Gedung Sate + 90 menit kuliner (+ waktu tempuh) — sebelumnya kuliner tidak dihitung
  const withFood = estimatePlan([mockPlan.placesById['gedung-sate'], { lat: -6.916, lon: 107.6093, default_visit_min: 90 }], { lat: -6.9218, lon: 107.6071 });
  expect(withFood.visitMin).toBe(150);
  mockPlan.selectedIds = [];
  mockPlan.placesById = {};
  mockPlan.foods = [];
});