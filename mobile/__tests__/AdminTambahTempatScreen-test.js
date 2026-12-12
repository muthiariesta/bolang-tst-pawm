// UI admin · Tambah/Edit Tempat (aturan bisnis 9): validasi form, ID otomatis dari nama, POST /places,
// PATCH /places/{id} saat edit, galat server, dan penolakan untuk akun non-admin.
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AdminTambahTempatScreen from '../src/screens/AdminTambahTempatScreen';

const mockAuth = { isAdmin: true, withAuth: (fn, ...a) => fn('tok', ...a) };
const mockDialog = { alert: jest.fn() };
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../src/context/DialogContext', () => ({ useDialog: () => mockDialog }));
jest.mock('../src/services/ApiService', () => ({ createPlace: jest.fn(async (t, p) => p), updatePlace: jest.fn(async (t, id, p) => p) }));
const Api = require('../src/services/ApiService');

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const nav = () => ({ goBack: jest.fn() });
const renderScreen = (navigation, params) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AdminTambahTempatScreen navigation={navigation} route={{ params }} />
    </SafeAreaProvider>,
  );
const fillValid = () => {
  fireEvent.changeText(screen.getByPlaceholderText('mis. Curug Cimahi'), 'Curug Cimahi');
  fireEvent.changeText(screen.getByPlaceholderText('-6.8179'), '-6.7983');
  fireEvent.changeText(screen.getByPlaceholderText('107.5503'), '107.5779');
  fireEvent.changeText(screen.getByPlaceholderText('mis. 32.17.01'), '32.17.01');
};

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.isAdmin = true;
});

test('form kosong menampilkan pesan validasi dan tidak mengirim', async () => {
  renderScreen(nav());
  await act(async () => fireEvent.press(screen.getByTestId('btn-save-place')));
  expect(screen.getByText('Nama tempat wajib diisi')).toBeTruthy();
  expect(screen.getByText('Latitude wajib angka')).toBeTruthy();
  expect(screen.getByText('Format kode kecamatan, mis. 32.17.01')).toBeTruthy();
  expect(Api.createPlace).not.toHaveBeenCalled();
});

test('koordinat di luar Bandung Raya dan jam tutup sebelum jam buka ditolak', async () => {
  renderScreen(nav());
  fillValid();
  fireEvent.changeText(screen.getByPlaceholderText('-6.8179'), '-7.8');
  fireEvent.changeText(screen.getByPlaceholderText('107.5503'), '110.4');
  fireEvent.changeText(screen.getByPlaceholderText('06:00'), '18:00');
  await act(async () => fireEvent.press(screen.getByTestId('btn-save-place')));
  expect(screen.getByText('Koordinat di luar Bandung Raya')).toBeTruthy();
  expect(screen.getByText('Jam tutup harus setelah jam buka')).toBeTruthy();
  expect(Api.createPlace).not.toHaveBeenCalled();
});

test('ID dibuat otomatis dari nama; simpan mengirim POST /places lengkap', async () => {
  const navigation = nav();
  renderScreen(navigation);
  fillValid();
  expect(screen.getByDisplayValue('curug-cimahi')).toBeTruthy();
  fireEvent.press(screen.getByTestId('chip-air-terjun'));
  fireEvent.press(screen.getByTestId('chip-mon')); // tutup Senin
  fireEvent.changeText(screen.getByDisplayValue('60'), '90');
  fireEvent(screen.getByTestId('toggle-outdoor'), 'valueChange', false);
  await act(async () => fireEvent.press(screen.getByTestId('btn-save-place')));
  const [, place] = Api.createPlace.mock.calls[0];
  expect(place).toEqual(
    expect.objectContaining({ id: 'curug-cimahi', name: 'Curug Cimahi', lat: -6.7983, lon: 107.5779, region_code: '32.17.01', category: 'air-terjun', default_visit_min: 90, outdoor: false }),
  );
  expect(place.opening_hours.mon).toBeNull();
  expect(place.opening_hours.tue).toEqual(['08:00', '17:00']);
  expect(place.description).toBeUndefined();
  const [title, , buttons] = mockDialog.alert.mock.calls[0];
  expect(title).toBe('Tersimpan');
  buttons.find((b) => b.text === 'Tambah lagi').onPress();
  await act(async () => {});
  expect(screen.queryByDisplayValue('Curug Cimahi')).toBeNull(); // form dikosongkan
  buttons.find((b) => b.text === 'Selesai').onPress();
  expect(navigation.goBack).toHaveBeenCalled();
});

test('ID yang diubah manual tidak lagi mengikuti nama', async () => {
  renderScreen(nav());
  fireEvent.changeText(screen.getByPlaceholderText('mis. Curug Cimahi'), 'Curug');
  fireEvent.changeText(screen.getByDisplayValue('curug'), 'Curug-Pelangi');
  fireEvent.changeText(screen.getByPlaceholderText('mis. Curug Cimahi'), 'Curug Pelangi Cisarua');
  expect(screen.getByDisplayValue('curug-pelangi')).toBeTruthy();
});

test('galat server ditampilkan di dialog', async () => {
  Api.createPlace.mockRejectedValueOnce(new Error('ID tempat sudah dipakai'));
  renderScreen(nav());
  fillValid();
  await act(async () => fireEvent.press(screen.getByTestId('btn-save-place')));
  expect(mockDialog.alert).toHaveBeenCalledWith('Gagal menyimpan', 'ID tempat sudah dipakai', undefined, expect.objectContaining({ tone: 'danger' }));
});

test('mode edit mengisi form dan mengirim PATCH tanpa id & verified_at', async () => {
  const navigation = nav();
  const place = {
    id: 'kawah-putih', name: 'Kawah Putih', lat: -7.1662, lon: 107.4021, region_code: '32.04.37', category: 'kawah', default_visit_min: 120, outdoor: true,
    verified_at: '2026-01-10', description: 'Danau kawah', opening_hours: { mon: ['07:00', '17:00'], tue: ['07:00', '17:00'], wed: ['07:00', '17:00'], thu: ['07:00', '17:00'], fri: ['07:00', '17:00'], sat: ['07:00', '18:00'], sun: ['07:00', '18:00'] },
  };
  renderScreen(navigation, { place });
  expect(screen.getByText('Edit Tempat')).toBeTruthy();
  expect(screen.getByDisplayValue('Kawah Putih')).toBeTruthy();
  expect(screen.getByText(/Jam buka tempat ini berbeda tiap hari/)).toBeTruthy();
  fireEvent.changeText(screen.getByDisplayValue('Kawah Putih'), 'Kawah Putih Ciwidey');
  expect(screen.getByDisplayValue('kawah-putih')).toBeTruthy(); // ID tidak ikut berubah
  fireEvent.changeText(screen.getByDisplayValue('Danau kawah'), '');
  await act(async () => fireEvent.press(screen.getByText('Simpan perubahan')));
  const [, id, patch] = Api.updatePlace.mock.calls[0];
  expect(id).toBe('kawah-putih');
  expect(patch).toEqual(expect.objectContaining({ name: 'Kawah Putih Ciwidey', description: null }));
  expect(patch).not.toHaveProperty('id');
  expect(patch).not.toHaveProperty('verified_at');
  const [title, , buttons] = mockDialog.alert.mock.calls[0];
  expect(title).toBe('Perubahan tersimpan');
  buttons[0].onPress();
  expect(navigation.goBack).toHaveBeenCalled();
});

test('akun non-admin melihat pesan khusus admin tanpa form', () => {
  mockAuth.isAdmin = false;
  renderScreen(nav());
  expect(screen.getByText('Khusus admin tim')).toBeTruthy();
  expect(screen.queryByTestId('btn-save-place')).toBeNull();
});
