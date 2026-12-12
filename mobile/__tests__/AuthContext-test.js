// AuthContext: login/daftar menyimpan sesi, pemulihan sesi saat aplikasi dibuka, token kedaluwarsa → keluar,
// mode Wisatawan/Agen hanya untuk akun agen. storage: expo-secure-store dengan cadangan memori.
import { Text } from 'react-native';
import { render, waitFor, act } from '@testing-library/react-native';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import * as Storage from '../src/services/storage';
import { ApiError } from '../src/services/errors';

const mockStore = {};
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k) => (k in mockStore ? mockStore[k] : null)),
  setItemAsync: jest.fn(async (k, v) => {
    mockStore[k] = v;
  }),
  deleteItemAsync: jest.fn(async (k) => {
    delete mockStore[k];
  }),
}));
jest.mock('../src/services/ApiService', () => ({
  login: jest.fn(async () => ({ token: 'tok-baru', user: { id: 2, name: 'Sari', role: 'user', agent_id: null } })),
  register: jest.fn(async () => ({ id: 2 })),
  getMe: jest.fn(async () => ({ id: 2, name: 'Sari', role: 'user', agent_id: null })),
}));
const Api = require('../src/services/ApiService');

let auth;
const Probe = () => {
  auth = useAuth();
  return <Text>{auth.ready ? 'siap' : 'memuat'}</Text>;
};
const mount = async () => {
  const r = render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
  await waitFor(() => expect(auth.ready).toBe(true));
  return r;
};

beforeEach(() => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  jest.clearAllMocks();
});

test('tanpa sesi tersimpan: tamu, belum onboarding', async () => {
  await mount();
  expect(auth.isLoggedIn).toBe(false);
  expect(auth.onboarded).toBe(false);
  expect(auth.mode).toBe('wisatawan');
});

test('login menyimpan token dan data user di secure store', async () => {
  await mount();
  await act(async () => auth.login('sari@email.com', 'rahasia123'));
  expect(auth.isLoggedIn).toBe(true);
  expect(auth.user.name).toBe('Sari');
  expect(mockStore[Storage.KEYS.token]).toBe('tok-baru');
  expect(JSON.parse(mockStore[Storage.KEYS.user]).id).toBe(2);
});

test('daftar langsung masuk; onboarding tersimpan', async () => {
  await mount();
  await act(async () => auth.register('Sari', 'sari@email.com', 'rahasia123'));
  expect(Api.register).toHaveBeenCalledWith('Sari', 'sari@email.com', 'rahasia123');
  expect(Api.login).toHaveBeenCalledWith('sari@email.com', 'rahasia123');
  await act(async () => auth.completeOnboarding());
  expect(mockStore[Storage.KEYS.onboarded]).toBe('1');
});

test('sesi dipulihkan saat dibuka dan diperbarui dari /auth/me', async () => {
  mockStore[Storage.KEYS.token] = 'tok-lama';
  mockStore[Storage.KEYS.user] = JSON.stringify({ id: 2, name: 'Nama Lama', role: 'user' });
  mockStore[Storage.KEYS.onboarded] = '1';
  Api.getMe.mockResolvedValueOnce({ id: 2, name: 'Nama Baru', role: 'admin', agent_id: null });
  await mount();
  expect(auth.isLoggedIn).toBe(true);
  expect(auth.onboarded).toBe(true);
  await waitFor(() => expect(auth.user.name).toBe('Nama Baru'));
  expect(auth.isAdmin).toBe(true);
  expect(Api.getMe).toHaveBeenCalledWith('tok-lama');
});

test('token kedaluwarsa saat dibuka → keluar otomatis', async () => {
  mockStore[Storage.KEYS.token] = 'tok-kedaluwarsa';
  Api.getMe.mockRejectedValueOnce(new ApiError('Sesi berakhir', { status: 401, code: 'TOKEN_EXPIRED' }));
  await mount();
  await waitFor(() => expect(auth.isLoggedIn).toBe(false));
  expect(mockStore[Storage.KEYS.token]).toBeUndefined();
});

test('withAuth meneruskan token; 401 membuat pengguna keluar, galat lain tidak', async () => {
  await mount();
  await act(async () => auth.login('sari@email.com', 'rahasia123'));
  const fn = jest.fn(async (token, id) => `${token}:${id}`);
  await expect(auth.withAuth(fn, 'it1')).resolves.toBe('tok-baru:it1');
  await act(async () => {
    await expect(auth.withAuth(async () => { throw new ApiError('Server mati', { status: 503, code: 'SERVER_DOWN' }); })).rejects.toBeTruthy();
  });
  expect(auth.isLoggedIn).toBe(true);
  await act(async () => {
    await expect(auth.withAuth(async () => { throw new ApiError('Login ulang', { status: 401, code: 'TOKEN_EXPIRED' }); })).rejects.toBeTruthy();
  });
  expect(auth.isLoggedIn).toBe(false);
});

test('mode Agen hanya berlaku untuk akun agen dan diingat; logout kembali ke Wisatawan', async () => {
  Api.login.mockResolvedValueOnce({ token: 'tok-agen', user: { id: 7, name: 'Sora', role: 'user', agent_id: 'agt_sora' } });
  await mount();
  await act(async () => auth.login('agen@bolang.id', 'bolang2026'));
  expect(auth.isAgent).toBe(true);
  await act(async () => auth.setMode('agen'));
  expect(auth.mode).toBe('agen');
  expect(mockStore[Storage.KEYS.mode]).toBe('agen');
  await act(async () => auth.logout());
  expect(auth.mode).toBe('wisatawan');
  expect(mockStore[Storage.KEYS.mode]).toBeUndefined();
});

test('akun bukan agen tidak bisa masuk mode Agen; refreshUser mengisi agent_id setelah disetujui', async () => {
  await mount();
  await act(async () => auth.login('sari@email.com', 'rahasia123'));
  await act(async () => auth.setMode('agen'));
  expect(auth.mode).toBe('wisatawan');
  Api.getMe.mockResolvedValueOnce({ id: 2, name: 'Sari', role: 'user', agent_id: 'agt_baru' });
  await act(async () => auth.refreshUser());
  expect(auth.isAgent).toBe(true);
  expect(auth.mode).toBe('agen'); // pilihan tadi tersimpan, sekarang berlaku
});

test('storage: bila secure store gagal, nilai disimpan di memori', async () => {
  const SecureStore = require('expo-secure-store');
  SecureStore.setItemAsync.mockRejectedValueOnce(new Error('tidak tersedia'));
  SecureStore.getItemAsync.mockRejectedValueOnce(new Error('tidak tersedia'));
  await Storage.setItem('kunci', 'nilai');
  await expect(Storage.getItem('kunci')).resolves.toBe('nilai');
  SecureStore.deleteItemAsync.mockRejectedValueOnce(new Error('tidak tersedia'));
  await expect(Storage.removeItem('kunci')).resolves.toBeUndefined();
});
