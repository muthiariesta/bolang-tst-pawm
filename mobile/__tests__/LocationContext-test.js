// Izin lokasi: dicek ulang saat aplikasi aktif lagi (mis. setelah diubah di Pengaturan HP),
// dan tombol "Buka Pengaturan" untuk izin yang ditolak permanen.
import { renderHook, act, waitFor } from '@testing-library/react-native';
import { AppState, Linking } from 'react-native';
import * as Location from 'expo-location';
import { LocationProvider, useLocation } from '../src/context/LocationContext';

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
jest.mock('../src/services/storage', () => ({ getItem: jest.fn(async () => '1'), setItem: jest.fn(async () => {}) }));

let appStateHandler;
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, fn) => {
    appStateHandler = fn;
    return { remove: jest.fn() };
  });
});

const wrapper = ({ children }) => <LocationProvider>{children}</LocationProvider>;

test('ditolak lalu diizinkan lewat Pengaturan HP: saat kembali ke aplikasi, posisi langsung dipakai', async () => {
  Location.getForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'denied', canAskAgain: false });
  const { result } = renderHook(() => useLocation(), { wrapper });
  await waitFor(() => expect(result.current.status).toBe('denied'));
  expect(result.current.isLive).toBe(false);
  expect(result.current.originLabel).not.toBe('posisimu'); // acuan Alun-Alun
  expect(result.current.canAskAgain).toBe(false);

  Location.getForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'granted', canAskAgain: true });
  await act(async () => appStateHandler('active'));
  await waitFor(() => expect(result.current.isLive).toBe(true));
  expect(result.current.originLabel).toBe('posisimu');
});

test('izin dicabut saat aplikasi di latar belakang: kembali memakai Alun-Alun', async () => {
  Location.getForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'granted', canAskAgain: true });
  const { result } = renderHook(() => useLocation(), { wrapper });
  await waitFor(() => expect(result.current.isLive).toBe(true));

  await act(async () => appStateHandler('background'));
  Location.getForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'denied', canAskAgain: true });
  await act(async () => appStateHandler('active'));
  await waitFor(() => expect(result.current.status).toBe('denied'));
  expect(result.current.isLive).toBe(false);
  expect(result.current.coords).toBe(null);
});

test('openSettings membuka halaman Pengaturan aplikasi', async () => {
  Location.getForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'denied', canAskAgain: false });
  const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  const { result } = renderHook(() => useLocation(), { wrapper });
  await waitFor(() => expect(result.current.status).toBe('denied'));
  await act(async () => result.current.openSettings());
  expect(open).toHaveBeenCalled();
});
