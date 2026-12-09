// Detail Kuliner: struktur sama dengan Detail Tempat (tombol rute bulat, "Tambah ke rencana" di bawah).
import { render, screen, fireEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Linking } from 'react-native';
import DetailKulinerScreen from '../src/screens/DetailKulinerScreen';
import { ROUTES } from '../src/navigation/routes';

const mockPlan = { foods: [], isFoodSelected: (id) => mockPlan.foods.some((f) => f.id === id), toggleFood: jest.fn(), count: 0 };
const mockToast = { show: jest.fn() };
jest.mock('../src/context/PlanContext', () => ({ usePlan: () => mockPlan }));
jest.mock('../src/context/ToastContext', () => ({ useToast: () => mockToast, planToast: (p, adding, n) => ({ message: p.name, adding, n }) }));
jest.mock('../src/context/LocationContext', () => ({ useLocation: () => ({ isLive: false, originLabel: 'Alun-Alun', distanceTo: () => 811 }) }));
jest.mock('../src/services/ApiService', () => ({ getPlaces: jest.fn(async () => ({ items: [] })) }));
jest.mock('../src/components/InteractiveMap', () => () => null);

const food = { id: 21, name: 'Pasar Cihapit', cuisine: 'Makanan berat', open_now: true, closes_at: '16:00', lat: -6.9, lon: 107.62 };
const navigation = { navigate: jest.fn(), goBack: jest.fn(), push: jest.fn() };
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const renderScreen = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DetailKulinerScreen navigation={navigation} route={{ params: { food } }} />
    </SafeAreaProvider>,
  );

beforeEach(() => {
  mockPlan.foods = [];
  jest.clearAllMocks();
});

test('tombol bawah "Tambah ke rencana" memasukkan tempat makan ke rencana', () => {
  renderScreen();
  expect(screen.queryByText('Petunjuk arah')).toBeNull();
  expect(screen.queryByText(/Data kuliner dari Bandung Xplore/)).toBeNull();
  expect(screen.getByText('Status')).toBeTruthy(); // bagian status tetap ada
  fireEvent.press(screen.getByTestId('btn-food-add'));
  expect(mockPlan.toggleFood).toHaveBeenCalledWith(food);
  expect(mockToast.show).toHaveBeenCalled();
});

test('sudah dipilih: tombol berubah jadi "Lihat rencana" ke Buat Itinerary', () => {
  mockPlan.foods = [food];
  mockPlan.count = 3;
  renderScreen();
  fireEvent.press(screen.getByText('Lihat rencana (3)'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.BUAT_ITINERARY);
  mockPlan.count = 0;
});

test('tombol rute bulat membuka petunjuk arah di Maps', () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  renderScreen();
  fireEvent.press(screen.getByLabelText('Petunjuk rute ke tempat makan ini'));
  expect(open).toHaveBeenCalledWith(expect.stringContaining('maps/dir'));
});

test('tingkat harga dari price_level 1-4 ditampilkan sebagai kata, bukan "RpRp"', () => {
  const { priceLabel } = require('../src/screens/DetailKulinerScreen');
  expect([1, 2, 3, 4].map(priceLabel)).toEqual(['Murah', 'Sedang', 'Agak mahal', 'Mahal']);
  expect(priceLabel(null)).toBe('–');
  expect(priceLabel(9)).toBe('Mahal');
});
