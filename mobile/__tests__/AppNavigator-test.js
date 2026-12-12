// AppNavigator: layar awal (Onboarding / tab), susunan tab per peran (wisatawan, admin, mode Agen),
// tombol + di tengah, dan layar admin yang hanya terdaftar untuk akun admin. Isi layar diganti tiruan.
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AppNavigator from '../src/navigation/AppNavigator';
import { ROUTES } from '../src/navigation/routes';

const mockAuth = { ready: true, token: null, isAdmin: false, mode: 'wisatawan' };
const mockPlan = { count: 0 };
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../src/context/PlanContext', () => ({ usePlan: () => mockPlan }));
jest.mock('../src/components/LocationPermissionModal', () => () => null);
jest.mock('expo-splash-screen', () => ({ hideAsync: jest.fn(async () => {}), preventAutoHideAsync: jest.fn(async () => {}) }));
function mockScreen(name) {
  return {
  __esModule: true,
  default: ({ navigation }) => {
    const { Text: T, Pressable: P } = require('react-native');
    return (
      <>
        <T>{`layar ${name}`}</T>
        <P testID={`buka-admin-${name}`} onPress={() => navigation.navigate('AdminDetailAgen', { agentId: 'x' })} />
      </>
    );
  },
  };
}
jest.mock('../src/screens/OnboardingScreen', () => mockScreen('Onboarding'));
jest.mock('../src/screens/AuthScreen', () => mockScreen('Auth'));
jest.mock('../src/screens/JelajahiScreen', () => mockScreen('Jelajahi'));
jest.mock('../src/screens/RencanaSayaScreen', () => mockScreen('RencanaSaya'));
jest.mock('../src/screens/TemplateScreen', () => mockScreen('Template'));
jest.mock('../src/screens/ProfilScreen', () => mockScreen('Profil'));
jest.mock('../src/screens/DetailTempatScreen', () => mockScreen('DetailTempat'));
jest.mock('../src/screens/DetailKulinerScreen', () => mockScreen('DetailKuliner'));
jest.mock('../src/screens/BuatItineraryScreen', () => mockScreen('BuatItinerary'));
jest.mock('../src/screens/MenyusunScreen', () => mockScreen('Menyusun'));
jest.mock('../src/screens/DetailItineraryScreen', () => mockScreen('DetailItinerary'));
jest.mock('../src/screens/UsulanPenggantiScreen', () => mockScreen('UsulanPengganti'));
jest.mock('../src/screens/AdminTambahTempatScreen', () => mockScreen('AdminTambahTempat'));
jest.mock('../src/screens/AdminDetailAgenScreen', () => mockScreen('AdminDetailAgen'));
jest.mock('../src/screens/AdminDetailPengajuanScreen', () => mockScreen('AdminDetailPengajuan'));
jest.mock('../src/screens/PilihAgenScreen', () => mockScreen('PilihAgen'));
jest.mock('../src/screens/PesanAgenScreen', () => mockScreen('PesanAgen'));
jest.mock('../src/screens/AjukanAgenScreen', () => mockScreen('AjukanAgen'));
jest.mock('../src/screens/AgenPesananScreen', () => mockScreen('AgenPesanan'));
jest.mock('../src/screens/AgenRiwayatScreen', () => mockScreen('AgenRiwayat'));
jest.mock('../src/screens/AgenDetailPesananScreen', () => mockScreen('AgenDetailPesanan'));
jest.mock('../src/screens/TentangScreen', () => mockScreen('Tentang'));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const renderApp = (props = { fontsLoaded: true }) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AppNavigator {...props} />
    </SafeAreaProvider>,
  );

beforeEach(() => {
  Object.assign(mockAuth, { ready: true, token: null, isAdmin: false, mode: 'wisatawan' });
  mockPlan.count = 0;
});

test('belum siap (sesi atau font belum dimuat): tidak merender apa pun, splash tetap tampil', () => {
  const SplashScreen = require('expo-splash-screen');
  SplashScreen.hideAsync.mockClear();
  renderApp({ fontsLoaded: false });
  expect(screen.queryByText(/layar /)).toBeNull();
  expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
});

test('belum login: mulai dari Onboarding dan splash disembunyikan', async () => {
  const SplashScreen = require('expo-splash-screen');
  renderApp();
  await waitFor(() => expect(screen.getByText('layar Onboarding')).toBeTruthy());
  expect(SplashScreen.hideAsync).toHaveBeenCalled();
});

test('wisatawan login: tab Jelajahi, Rencana, Template, Profil; tombol + ke Buat Itinerary dengan badge', async () => {
  Object.assign(mockAuth, { token: 'tok' });
  mockPlan.count = 12;
  renderApp();
  await waitFor(() => expect(screen.getByText('layar Jelajahi')).toBeTruthy());
  [ROUTES.JELAJAHI, ROUTES.RENCANA, ROUTES.TEMPLATE, ROUTES.PROFIL].forEach((r) => expect(screen.getByTestId(`tabbar-${r}`)).toBeTruthy());
  expect(screen.queryByTestId(`tabbar-${ROUTES.AGEN_PESANAN}`)).toBeNull();
  expect(screen.getByText('9+')).toBeTruthy();
  expect(screen.getByLabelText('Buat itinerary')).toBeTruthy();
  fireEvent.press(screen.getByTestId(`tabbar-${ROUTES.RENCANA}`));
  await waitFor(() => expect(screen.getByText('layar RencanaSaya')).toBeTruthy());
  fireEvent.press(screen.getByTestId('tabbar-fab'));
  await waitFor(() => expect(screen.getByText('layar BuatItinerary')).toBeTruthy());
});

test('admin: tombol + langsung ke Tambah Tempat, layar admin terdaftar', async () => {
  Object.assign(mockAuth, { token: 'tok', isAdmin: true });
  renderApp();
  await waitFor(() => expect(screen.getByText('layar Jelajahi')).toBeTruthy());
  expect(screen.getByLabelText('Tambah tempat')).toBeTruthy();
  fireEvent.press(screen.getByTestId('tabbar-fab'));
  await waitFor(() => expect(screen.getByText('layar AdminTambahTempat')).toBeTruthy());
});

test('bukan admin: layar admin tidak terdaftar sehingga tidak bisa dibuka', async () => {
  Object.assign(mockAuth, { token: 'tok', isAdmin: false });
  const err = jest.spyOn(console, 'error').mockImplementation(() => {});
  renderApp();
  await waitFor(() => expect(screen.getByText('layar Jelajahi')).toBeTruthy());
  fireEvent.press(screen.getByTestId('buka-admin-Jelajahi'));
  expect(screen.queryByText('layar AdminDetailAgen')).toBeNull();
  err.mockRestore();
});

test('mode Agen: tab Pesanan, Riwayat, Profil tanpa tombol +', async () => {
  Object.assign(mockAuth, { token: 'tok', mode: 'agen' });
  renderApp();
  await waitFor(() => expect(screen.getByText('layar AgenPesanan')).toBeTruthy());
  expect(screen.getByTestId(`tabbar-${ROUTES.AGEN_RIWAYAT}`)).toBeTruthy();
  expect(screen.getByText('Pesanan')).toBeTruthy();
  expect(screen.queryByTestId('tabbar-fab')).toBeNull();
  expect(screen.queryByTestId(`tabbar-${ROUTES.JELAJAHI}`)).toBeNull();
  fireEvent.press(screen.getByTestId(`tabbar-${ROUTES.AGEN_RIWAYAT}`));
  await waitFor(() => expect(screen.getByText('layar AgenRiwayat')).toBeTruthy());
});
