// Tampilan khusus admin (Figma 64–67): menu tombol +, Tambah Agen Wisata, Jelajahi tab Tempat / Agen.
// Wisatawan tidak boleh melihat perubahan apa pun. Data agen dari API admin (/admin/agents).
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import JelajahiScreen from '../src/screens/JelajahiScreen';
import AdminAddMenu from '../src/components/AdminAddMenu';
import AdminDetailAgenScreen from '../src/screens/AdminDetailAgenScreen';
import AdminTambahAgenScreen from '../src/screens/AdminTambahAgenScreen';
import { ROUTES } from '../src/navigation/routes';
import { validateAgent } from '../src/utils/validators';
import { adminGetAgents, createAgent, deleteAgent, updateAgent } from '../src/services/ApiService';
import { __resetAgents } from '../src/services/agentStore';

const mockAuth = { user: { name: 'Sari' }, isAdmin: false, withAuth: (fn, ...args) => fn('tok', ...args) };
const mockPlan = { isSelected: () => false, toggle: jest.fn(), isFoodSelected: () => false, toggleFood: jest.fn(), count: 0 };
const mockLocation = { isLive: true, origin: { lat: -6.9, lon: 107.4 }, distanceTo: () => 100 };

jest.mock('../src/context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../src/context/PlanContext', () => ({ usePlan: () => mockPlan }));
jest.mock('../src/context/LocationContext', () => ({ useLocation: () => mockLocation }));
const mockDialog = { alert: jest.fn() };
const mockToast = { show: jest.fn() };
jest.mock('../src/context/DialogContext', () => ({ useDialog: () => mockDialog }));
jest.mock('../src/context/ToastContext', () => ({ useToast: () => mockToast, planToast: () => ({}) }));
// Bentuk respons GET /admin/agents
const mockAdminAgents = [
  { id: 'agt_ciwidey', name: 'Kawan Ciwidey Tour', services: ['pemandu', 'transportasi'], vehicle: 'Elf', capacity: 6, price_guide_per_day: 400000, price_transport: 750000, whatsapp: '6280000000003' },
  { id: 'agt_sora', name: 'Sora Trip Bandung', services: ['pemandu', 'transportasi'], vehicle: 'Mobil', capacity: 4, price_guide_per_day: 250000, price_transport: 450000, whatsapp: '6281223456789' },
  { id: 'agt_pemandu', name: 'Pemandu Dago', services: ['pemandu'], vehicle: null, capacity: null, price_guide_per_day: 200000, price_transport: null, whatsapp: '6280000000002' },
];
jest.mock('../src/services/ApiService', () => {
  const { toAgent } = jest.requireActual('../src/data/agents');
  return {
  adminGetAgents: jest.fn(async () => mockAdminAgents.map(toAgent)),
  createAgent: jest.fn(async (token, body) => toAgent({ ...body, id: 'agt_baru', whatsapp: '6281299998888', verified: true, active: true })),
  updateAgent: jest.fn(async (token, id, patch) => toAgent({ ...mockAdminAgents.find((a) => a.id === id), ...patch })),
  deleteAgent: jest.fn(async () => null),
  getPlaces: jest.fn(async () => ({ items: [{ id: 'curug-malela', name: 'Curug Malela', category: 'air-terjun', outdoor: true, lat: -6.9, lon: 107.4 }], total: 1 })),
  getEvents: jest.fn(async () => []),
  getNearbyFood: jest.fn(async () => []),
  };
});

jest.setTimeout(30000);

const navigation = { navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true };
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = (ui) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);

beforeEach(() => {
  navigation.navigate.mockClear();
  navigation.goBack.mockClear();
  __resetAgents();
});

test('wisatawan: Jelajahi tanpa tab Tempat / Agen', async () => {
  mockAuth.isAdmin = false;
  wrap(<JelajahiScreen navigation={navigation} />);
  await waitFor(() => expect(screen.queryAllByText('Curug Malela').length).toBeGreaterThan(0));
  expect(screen.queryByTestId('linetab-agen')).toBeNull();
  expect(screen.getByPlaceholderText('Cari tempat atau kuliner')).toBeTruthy();
});

test('admin: tab Agen menampilkan agen mitra tanpa chip filter, buka detail agen', async () => {
  mockAuth.isAdmin = true;
  wrap(<JelajahiScreen navigation={navigation} />);
  await waitFor(() => expect(screen.queryAllByText('Curug Malela').length).toBeGreaterThan(0));
  expect(screen.getByPlaceholderText('Cari tempat atau agen')).toBeTruthy();
  fireEvent.press(screen.getByTestId('linetab-agen'));
  expect(screen.getByText('Agen mitra')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('3 agen')).toBeTruthy());
  expect(adminGetAgents).toHaveBeenCalledWith('tok');
  expect(screen.getByText('Sora Trip Bandung')).toBeTruthy();
  expect(screen.queryByText('Curug Malela')).toBeNull();

  expect(screen.queryByTestId('chip-verified')).toBeNull();
  expect(screen.queryByTestId('chip-inactive')).toBeNull();
  expect(screen.queryByText('Aktif')).toBeNull();
  expect(screen.queryByText('Belum aktif')).toBeNull();
  expect(screen.getByText('Rp700.000 / grup')).toBeTruthy();
  expect(screen.getByText('Mobil · 4 orang')).toBeTruthy();
  expect(screen.getByText('Elf · 6 orang')).toBeTruthy();
  expect(screen.getByText('Rp200.000 / grup')).toBeTruthy();
  fireEvent.press(screen.getByTestId('agent-row-agt_pemandu'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.ADMIN_DETAIL_AGEN, { agentId: 'agt_pemandu' });
});

test('menu tombol + admin: pilih Tempat baru atau Agen wisata', () => {
  const onSelect = jest.fn();
  wrap(<AdminAddMenu visible onClose={jest.fn()} onSelect={onSelect} />);
  expect(screen.getByText('Mau tambah apa?')).toBeTruthy();
  fireEvent.press(screen.getByTestId('admin-add-agen'));
  expect(onSelect).toHaveBeenCalledWith('agen');
  fireEvent.press(screen.getByTestId('admin-add-tempat'));
  expect(onSelect).toHaveBeenCalledWith('tempat');
});

test('validasi form agen: WhatsApp wajib, kapasitas hanya untuk transportasi', () => {
  const ok = { name: 'Sora Trip', contact: '0812-2345-6789', services: ['pemandu', 'transportasi'], vehicleType: 'Mobil', groupSize: '6', priceGuide: '250000', priceTransport: '450000' };
  expect(validateAgent(ok)).toEqual({});
  const bad = validateAgent({ ...ok, name: 'S', contact: '123', services: [], groupSize: '0' });
  expect(Object.keys(bad).sort()).toEqual(['contact', 'name', 'services']);
  expect(validateAgent({ ...ok, groupSize: '0' }).groupSize).toBeTruthy();
  expect(validateAgent({ ...ok, priceTransport: '' }).priceTransport).toBeTruthy();
  expect(validateAgent({ ...ok, contact: '' }).contact).toBeTruthy();
  expect(validateAgent({ ...ok, services: ['pemandu'], vehicleType: '', groupSize: '', priceTransport: '' })).toEqual({});
});

test('bukan admin: Detail Agen & Tambah/Edit Agen terkunci, isi tidak dirender', () => {
  mockAuth.isAdmin = false;
  wrap(<AdminDetailAgenScreen navigation={navigation} route={{ params: { agentId: 'agt_sora' } }} />);
  expect(screen.getByText('Khusus admin tim')).toBeTruthy();
  expect(screen.queryByText('Sora Trip Bandung')).toBeNull();
  expect(screen.queryByTestId('btn-delete-agent')).toBeNull();
  screen.unmount();
  wrap(<AdminTambahAgenScreen navigation={navigation} route={{ params: { agentId: 'agt_sora' } }} />);
  expect(screen.getByText('Khusus admin tim')).toBeTruthy();
  expect(screen.queryByTestId('btn-save-agent')).toBeNull();
});

test('admin: Detail Agen menampilkan layanan, Edit agen, dan dialog Hapus agen', async () => {
  mockAuth.isAdmin = true;
  mockDialog.alert.mockClear();
  wrap(<AdminDetailAgenScreen navigation={navigation} route={{ params: { agentId: 'agt_sora' } }} />);
  await waitFor(() => expect(screen.getByText('Sora Trip Bandung')).toBeTruthy());
  expect(screen.getByText('0812-2345-6789')).toBeTruthy();
  expect(screen.queryByText('Mitra terverifikasi')).toBeNull();
  expect(screen.queryByText('Aktif')).toBeNull();
  expect(screen.getByTestId('price-total')).toHaveTextContent('Rp700.000');
  expect(screen.getByText('Rp250.000 / hari')).toBeTruthy();
  expect(screen.getByText('Transportasi · mobil')).toBeTruthy();
  expect(screen.getByText('4 orang')).toBeTruthy();
  fireEvent.press(screen.getByTestId('btn-edit-agent-cta'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.ADMIN_TAMBAH_AGEN, { agentId: 'agt_sora' });
  fireEvent.press(screen.getByTestId('btn-delete-agent'));
  expect(mockDialog.alert).toHaveBeenCalledWith('Hapus agen ini?', expect.stringContaining('Sora Trip Bandung akan dihapus'), expect.any(Array), { tone: 'danger' });
  expect(screen.queryByText('Template yang dilayani')).toBeNull();
  expect(screen.queryByText('Rating')).toBeNull();
  // Tekan "Hapus agen" di dialog → DELETE /admin/agents/{id}
  const buttons = mockDialog.alert.mock.calls[0][2];
  await act(() => buttons.find((b) => b.style === 'destructive').onPress());
  expect(deleteAgent).toHaveBeenCalledWith('tok', 'agt_sora');
  expect(mockToast.show).toHaveBeenCalledWith(expect.objectContaining({ message: 'Agen dihapus' }));
  expect(navigation.goBack).toHaveBeenCalled();
});

// Tambah & Edit Agen memakai isian yang sama: tanpa logo dan tanpa template yang dilayani
const FIELDS = ['input-agent-name', 'input-agent-contact', 'input-agent-vehicle', 'input-agent-capacity', 'input-agent-price-guide', 'input-agent-price-transport'];
const expectSameForm = () => {
  FIELDS.forEach((id) => expect(screen.getByTestId(id)).toBeTruthy());
  expect(screen.getByText('Layanan')).toBeTruthy();
  expect(screen.queryByText(/logo/i)).toBeNull();
  expect(screen.queryByText('Template yang dilayani')).toBeNull();
  expect(screen.queryByText('Mitra terverifikasi')).toBeNull();
};

test('admin: Edit Agen terisi data agen dari API, simpan lewat PATCH', async () => {
  mockAuth.isAdmin = true;
  wrap(<AdminTambahAgenScreen navigation={navigation} route={{ params: { agentId: 'agt_sora' } }} />);
  expect(screen.getByText('Edit Agen')).toBeTruthy();
  await waitFor(() => expect(screen.getByDisplayValue('Sora Trip Bandung')).toBeTruthy());
  expect(screen.getByDisplayValue('0812-2345-6789')).toBeTruthy();
  expect(screen.getByDisplayValue('Rp250.000')).toBeTruthy();
  expect(screen.getByDisplayValue('Rp450.000')).toBeTruthy();
  expect(screen.getByText('Simpan perubahan')).toBeTruthy();
  expectSameForm();
  fireEvent.changeText(screen.getByTestId('input-agent-name'), 'Sora Trip Baru');
  fireEvent.press(screen.getByTestId('btn-save-agent'));
  await waitFor(() => expect(updateAgent).toHaveBeenCalledWith('tok', 'agt_sora', expect.objectContaining({ name: 'Sora Trip Baru', whatsapp: '0812-2345-6789', capacity: 4, price_guide_per_day: 250000, price_transport: 450000 })));
  expect(mockDialog.alert).toHaveBeenCalledWith('Perubahan tersimpan', expect.any(String), expect.any(Array), expect.any(Object));
});

test('admin: Tambah Agen Wisata memakai isian yang sama, kosong', () => {
  mockAuth.isAdmin = true;
  wrap(<AdminTambahAgenScreen navigation={navigation} route={{ params: {} }} />);
  expect(screen.getByText('Tambah Agen Wisata')).toBeTruthy();
  expect(screen.getByText('Simpan agen')).toBeTruthy();
  expect(screen.getByTestId('input-agent-name').props.value).toBe('');
  expectSameForm();
});

test('admin: Tambah Agen Wisata mengirim POST /admin/agents', async () => {
  mockAuth.isAdmin = true;
  mockDialog.alert.mockClear();
  wrap(<AdminTambahAgenScreen navigation={navigation} route={{ params: {} }} />);
  fireEvent.changeText(screen.getByTestId('input-agent-name'), 'Bandung Ceria');
  fireEvent.changeText(screen.getByTestId('input-agent-contact'), '0812-9999-8888');
  fireEvent.changeText(screen.getByTestId('input-agent-vehicle'), 'Mobil');
  fireEvent.changeText(screen.getByTestId('input-agent-capacity'), '5');
  fireEvent.changeText(screen.getByTestId('input-agent-price-guide'), '200000');
  fireEvent.changeText(screen.getByTestId('input-agent-price-transport'), '400000');
  expect(screen.getByTestId('form-price-total')).toHaveTextContent('Rp600.000');
  fireEvent.press(screen.getByTestId('btn-save-agent'));
  await waitFor(() =>
    expect(createAgent).toHaveBeenCalledWith('tok', {
      name: 'Bandung Ceria',
      whatsapp: '0812-9999-8888',
      services: ['pemandu', 'transportasi'],
      vehicle: 'Mobil',
      capacity: 5,
      price_guide_per_day: 200000,
      price_transport: 400000,
    }),
  );
  expect(mockDialog.alert).toHaveBeenCalledWith('Agen tersimpan', expect.stringContaining('Bandung Ceria'), expect.any(Array), expect.any(Object));
});
