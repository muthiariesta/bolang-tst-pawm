import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import DetailTempatScreen from '../src/screens/DetailTempatScreen';
import { ROUTES } from '../src/navigation/routes';

const place = { id: 'curug-dago', name: 'Curug Dago', category: 'curug', outdoor: true, lat: -6.87, lon: 107.62, region_code: '32.73.01', default_visit_min: 60, opening_hours: {} };
jest.mock('../src/components/InteractiveMap', () => () => null);
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ isAdmin: false, withAuth: (fn, ...a) => fn('tok', ...a) }) }));
jest.mock('../src/context/DialogContext', () => ({ useDialog: () => ({ alert: jest.fn() }) }));
jest.mock('../src/context/ToastContext', () => ({ useToast: () => ({ show: jest.fn() }), planToast: () => ({}) }));
jest.mock('../src/context/PlanContext', () => ({ usePlan: () => ({ isSelected: () => false, isFoodSelected: () => false, add: jest.fn(), count: 0 }) }));
jest.mock('../src/context/LocationContext', () => ({ useLocation: () => ({ isLive: false, distanceTo: () => 1000, ask: jest.fn() }) }));
jest.mock('../src/services/ApiService', () => ({
  getPlace: jest.fn(async () => ({ id: 'curug-dago', name: 'Curug Dago', category: 'curug', outdoor: true, lat: -6.87, lon: 107.62, region_code: '32.73.01', default_visit_min: 60, opening_hours: {} })),
  getPlaces: jest.fn(async () => ({ items: [{ id: 'curug-dago', name: 'Curug Dago' }, { id: 'tebing-keraton', name: 'Tebing Keraton' }, { id: 'gua-pawon', name: 'Gua Pawon' }] })),
  getTemplates: jest.fn(async () => [{ id: 't1', days: 1, place_ids: ['curug-dago', 'tebing-keraton'] }]),
  getEvents: jest.fn(async () => []),
  getStories: jest.fn(async () => []),
  getForecast: jest.fn(async () => []),
  getNearbyFood: jest.fn(async () => []),
  deletePlace: jest.fn(),
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

test('judul template dari nama tempat yang dilewati, dan ikut terisi saat dipakai', async () => {
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), push: jest.fn(), addListener: jest.fn(() => () => {}) };
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DetailTempatScreen navigation={navigation} route={{ params: { placeId: 'curug-dago', place } }} />
    </SafeAreaProvider>,
  );
  await waitFor(() => expect(screen.getByText('Curug Dago & Tebing Keraton')).toBeTruthy());
  expect(screen.queryByText('Template perjalanan')).toBeNull();
  fireEvent.press(screen.getByLabelText('Template Curug Dago & Tebing Keraton'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.BUAT_ITINERARY, { prefill: { place_ids: ['curug-dago', 'tebing-keraton'], days: 1, title: 'Curug Dago & Tebing Keraton', foods: [] } });
});