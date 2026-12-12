// UI-01 Onboarding (Mulai Petualangan / Masuk) dan layar Bantuan & tentang (tim, status server, Swagger).
import { AccessibilityInfo, Linking } from 'react-native';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import OnboardingScreen from '../src/screens/OnboardingScreen';
import TentangScreen from '../src/screens/TentangScreen';
import { ROUTES } from '../src/navigation/routes';
import { APP_INFO } from '../src/data/constants';

const mockAuth = { completeOnboarding: jest.fn(async () => {}) };
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../src/components/Illustration', () => () => null);
jest.mock('../src/services/ApiService', () => ({ health: jest.fn(), USE_DUMMY: false }));
const Api = require('../src/services/ApiService');

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = (ui) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);

beforeEach(() => jest.clearAllMocks());

describe('Onboarding', () => {
  test('Mulai Petualangan menyimpan status onboarding lalu membuka tab utama', async () => {
    const navigation = { reset: jest.fn() };
    wrap(<OnboardingScreen navigation={navigation} />);
    expect(screen.getByText('Jelajahi Bandung Bersama Bolang!')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('btn-start')));
    expect(mockAuth.completeOnboarding).toHaveBeenCalled();
    expect(navigation.reset).toHaveBeenCalledWith({ index: 0, routes: [{ name: ROUTES.MAIN }] });
  });

  test('"Sudah punya akun? Masuk" membuka layar masuk di atas tab utama', async () => {
    const navigation = { reset: jest.fn() };
    wrap(<OnboardingScreen navigation={navigation} />);
    await act(async () => fireEvent.press(screen.getByText(/Sudah punya akun/)));
    expect(navigation.reset).toHaveBeenCalledWith({ index: 1, routes: [{ name: ROUTES.MAIN }, { name: ROUTES.AUTH }] });
  });

  test('mode kurangi gerak: animasi tidak dijalankan, layar tetap bisa dipakai', async () => {
    const spy = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const navigation = { reset: jest.fn() };
    const { unmount } = wrap(<OnboardingScreen navigation={navigation} />);
    await act(async () => {});
    expect(spy).toHaveBeenCalled();
    await act(async () => fireEvent.press(screen.getByTestId('btn-start')));
    expect(navigation.reset).toHaveBeenCalled();
    unmount();
    spy.mockRestore();
  });
});

describe('Bantuan & tentang', () => {
  test('menampilkan nama & NIM tim serta status server aktif', async () => {
    Api.health.mockResolvedValue({ status: 'ok', version: '1.4.0' });
    wrap(<TentangScreen navigation={{ goBack: jest.fn() }} />);
    APP_INFO.team.forEach((m) => {
      expect(screen.getByText(m.name)).toBeTruthy();
      expect(screen.getByText(m.nim)).toBeTruthy();
    });
    expect(screen.getByText('Memeriksa server…')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Server aktif · 1.4.0')).toBeTruthy());
    expect(screen.queryByText(/Mode dummy aktif/)).toBeNull();
  });

  test('server tidak terjangkau; Cek ulang memeriksa lagi', async () => {
    Api.health.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce({ status: 'ok' });
    wrap(<TentangScreen navigation={{ goBack: jest.fn() }} />);
    await waitFor(() => expect(screen.getByText('Server tidak terjangkau')).toBeTruthy());
    await act(async () => fireEvent.press(screen.getByText('Cek ulang')));
    await waitFor(() => expect(screen.getByText(/Server aktif/)).toBeTruthy());
    expect(Api.health).toHaveBeenCalledTimes(2);
  });

  test('tombol Swagger membuka dokumentasi API dan tombol kembali berfungsi', async () => {
    Api.health.mockResolvedValue({ status: 'ok' });
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const navigation = { goBack: jest.fn() };
    wrap(<TentangScreen navigation={navigation} />);
    await waitFor(() => expect(screen.getByText(/Server aktif/)).toBeTruthy());
    fireEvent.press(screen.getByText('Dokumentasi API (Swagger)'));
    expect(open).toHaveBeenCalledWith(APP_INFO.apiDocs);
    fireEvent.press(screen.getByLabelText('Kembali'));
    expect(navigation.goBack).toHaveBeenCalled();
    open.mockRestore();
  });
});
