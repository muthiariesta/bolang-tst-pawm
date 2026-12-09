// Pop-up izin lokasi juga muncul dari bagian yang butuh lokasi (location.ask), bukan hanya saat awal.
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import { AppState, Linking, Pressable, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { LocationProvider, useLocation } from '../src/context/LocationContext';
import LocationPermissionModal from '../src/components/LocationPermissionModal';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(async () => null),
  watchPositionAsync: jest.fn(async (opts, cb) => {
    cb({ coords: { latitude: -6.89, longitude: 107.61, accuracy: 10 } });
    return { remove: jest.fn() };
  }),
}));
// sudah pernah ditanya saat awal → pop-up awal tidak muncul sendiri
jest.mock('../src/services/storage', () => ({ getItem: jest.fn(async () => '1'), setItem: jest.fn(async () => {}) }));

// waitFor bawaan 1 detik bisa kurang saat semua test berjalan bersamaan
const WAIT = { timeout: 5000 };

let appStateHandler;
let result;
beforeEach(() => {
  jest.clearAllMocks();
  result = undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, fn) => {
    appStateHandler = fn;
    return { remove: jest.fn() };
  });
});

function Probe() {
  const location = useLocation();
  return (
    <Pressable testID="probe" onPress={async () => (result = await location.ask('peta'))}>
      <Text>{location.isLive ? 'live' : 'alun-alun'}</Text>
    </Pressable>
  );
}

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const renderApp = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <LocationProvider>
        <Probe />
        <LocationPermissionModal />
      </LocationProvider>
    </SafeAreaProvider>,
  );

test('ask() memunculkan pop-up sesuai konteks; diizinkan → hasil granted dan posisi dipakai', async () => {
  Location.getForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'denied', canAskAgain: true });
  Location.requestForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'granted', canAskAgain: true });
  renderApp();
  await waitFor(() => expect(screen.getByText('alun-alun')).toBeTruthy(), WAIT);
  expect(screen.queryByText('Tampilkan posisimu di peta')).toBeNull();

  fireEvent.press(screen.getByTestId('probe'));
  await waitFor(() => expect(screen.getByText('Tampilkan posisimu di peta')).toBeTruthy(), WAIT);
  await act(async () => fireEvent.press(screen.getByTestId('btn-allow-location')));
  await waitFor(() => expect(result).toBe('granted'), WAIT);
  expect(screen.getByText('live')).toBeTruthy();
});

test('"Nanti saja" menutup pop-up dan ask() selesai tanpa izin', async () => {
  Location.getForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'denied', canAskAgain: true });
  renderApp();
  await waitFor(() => expect(screen.getByText('alun-alun')).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId('probe'));
  await waitFor(() => expect(screen.getByText('Tampilkan posisimu di peta')).toBeTruthy(), WAIT);
  await act(async () => fireEvent.press(screen.getByTestId('btn-later-location')));
  await waitFor(() => expect(result).toBe('denied'), WAIT);
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
});

test('ditolak permanen: tombol "Buka Pengaturan", kembali dengan izin aktif → pop-up tertutup sendiri', async () => {
  Location.getForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'denied', canAskAgain: false });
  const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  renderApp();
  await waitFor(() => expect(screen.getByText('alun-alun')).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId('probe'));
  await waitFor(() => expect(screen.getByTestId('btn-open-settings')).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId('btn-open-settings'));
  expect(open).toHaveBeenCalled();

  Location.getForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'granted', canAskAgain: true });
  await act(async () => appStateHandler('active'));
  await waitFor(() => expect(result).toBe('granted'), WAIT);
  expect(screen.getByText('live')).toBeTruthy();
});
