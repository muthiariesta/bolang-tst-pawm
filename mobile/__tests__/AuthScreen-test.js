// UI-02 Masuk / Daftar: validasi form, login/daftar memanggil AuthContext, galat server tampil di dialog.
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AuthScreen from '../src/screens/AuthScreen';
import { ROUTES } from '../src/navigation/routes';

const mockAuth = { login: jest.fn(async () => ({})), register: jest.fn(async () => ({})) };
const mockDialog = { alert: jest.fn() };
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../src/context/DialogContext', () => ({ useDialog: () => mockDialog }));
jest.mock('../src/services/ApiService', () => ({ USE_DUMMY: false }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const nav = (canGoBack = true) => ({ goBack: jest.fn(), reset: jest.fn(), canGoBack: () => canGoBack });
const renderScreen = (navigation, params = {}) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AuthScreen navigation={navigation} route={{ params }} />
    </SafeAreaProvider>,
  );

beforeEach(() => jest.clearAllMocks());

test('Masuk: email dan kata sandi divalidasi sebelum dikirim', async () => {
  renderScreen(nav());
  expect(screen.getByText('Selamat Datang Kembali!')).toBeTruthy();
  expect(screen.queryByTestId('input-nama')).toBeNull();
  await act(async () => fireEvent.press(screen.getByTestId('btn-submit')));
  expect(screen.getByText('Format email tidak valid')).toBeTruthy();
  expect(screen.getByText('Kata sandi minimal 8 karakter')).toBeTruthy();
  expect(mockAuth.login).not.toHaveBeenCalled();
});

test('Masuk berhasil: memanggil login lalu kembali ke layar sebelumnya', async () => {
  const navigation = nav();
  renderScreen(navigation);
  fireEvent.changeText(screen.getByTestId('input-email'), ' sari@email.com ');
  fireEvent.changeText(screen.getByTestId('input-password'), 'rahasia123');
  await act(async () => fireEvent.press(screen.getByTestId('btn-submit')));
  expect(mockAuth.login).toHaveBeenCalledWith(' sari@email.com ', 'rahasia123');
  expect(navigation.goBack).toHaveBeenCalled();
});

test('tombol Isi akun demo mengisi email dan kata sandi demo', async () => {
  renderScreen(nav());
  fireEvent.press(screen.getByText('Isi akun demo'));
  expect(screen.getByDisplayValue('demo@bolang.id')).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByTestId('btn-submit')));
  expect(mockAuth.login).toHaveBeenCalledWith('demo@bolang.id', 'bolang2026');
});

test('galat dari server ditampilkan di dialog, layar tidak ditutup', async () => {
  mockAuth.login.mockRejectedValueOnce(new Error('Email atau kata sandi salah.'));
  const navigation = nav();
  renderScreen(navigation);
  fireEvent.changeText(screen.getByTestId('input-email'), 'sari@email.com');
  fireEvent.changeText(screen.getByTestId('input-password'), 'salahsalah');
  await act(async () => fireEvent.press(screen.getByTestId('btn-submit')));
  expect(mockDialog.alert).toHaveBeenCalledWith('Gagal masuk', 'Email atau kata sandi salah.', undefined, expect.objectContaining({ tone: 'danger' }));
  expect(navigation.goBack).not.toHaveBeenCalled();
});

test('Daftar: nama wajib, lalu register dengan nama, email, kata sandi', async () => {
  const navigation = nav();
  renderScreen(navigation);
  fireEvent.press(screen.getByTestId('seg-daftar'));
  expect(screen.getByText('Mulai Sekarang!')).toBeTruthy();
  expect(screen.queryByText('Isi akun demo')).toBeNull();
  fireEvent.changeText(screen.getByTestId('input-email'), 'nadia@email.com');
  fireEvent.changeText(screen.getByTestId('input-password'), 'rahasia123');
  await act(async () => fireEvent.press(screen.getByTestId('btn-submit')));
  expect(screen.getByText('Nama wajib diisi')).toBeTruthy();
  fireEvent.changeText(screen.getByTestId('input-nama'), 'Nadia Putri');
  await act(async () => fireEvent.press(screen.getByTestId('btn-submit')));
  expect(mockAuth.register).toHaveBeenCalledWith('Nadia Putri', 'nadia@email.com', 'rahasia123');
  expect(navigation.goBack).toHaveBeenCalled();
});

test('dibuka langsung dalam mode daftar; Lanjut sebagai tamu tanpa layar sebelumnya kembali ke Main', async () => {
  const navigation = nav(false);
  renderScreen(navigation, { mode: 'daftar' });
  expect(screen.getByTestId('input-nama')).toBeTruthy();
  fireEvent.press(screen.getByText('Lanjut sebagai tamu'));
  expect(navigation.reset).toHaveBeenCalledWith({ index: 0, routes: [{ name: ROUTES.MAIN }] });
});
