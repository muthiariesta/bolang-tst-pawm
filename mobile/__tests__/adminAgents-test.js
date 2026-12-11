import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import JelajahiScreen from '../src/screens/JelajahiScreen';
import AdminDetailAgenScreen from '../src/screens/AdminDetailAgenScreen';
import AdminDetailPengajuanScreen from '../src/screens/AdminDetailPengajuanScreen';
import { ROUTES } from '../src/navigation/routes';
import { validateAgentApplication, validateOrder, validatePayment } from '../src/utils/validators';
import { adminApproveApplication, adminGetAgents, adminRejectApplication, deleteAgent, updateAgent } from '../src/services/ApiService';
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
// Bentuk respons GET /admin/agents (tarif per jam)
const mockAdminAgents = [
  { id: 'agt_ciwidey', name: 'Kawan Ciwidey Tour', services: ['pemandu', 'transportasi'], vehicle: 'Elf', capacity: 12, price_guide_per_hour: 40000, price_transport_per_hour: 80000, min_hours_per_day: 5, active: true, whatsapp: '6280000000003' },
  { id: 'agt_sora', name: 'Sora Trip Bandung', services: ['pemandu', 'transportasi'], vehicle: 'Mobil', capacity: 6, price_guide_per_hour: 30000, price_transport_per_hour: 50000, min_hours_per_day: 4, active: true, whatsapp: '6281223456789' },
  { id: 'agt_lembang', name: 'Lembang Bersama', services: ['pemandu', 'transportasi'], vehicle: 'Mobil', capacity: 6, price_guide_per_hour: 25000, price_transport_per_hour: 50000, min_hours_per_day: 4, active: false, whatsapp: '6280000000004' },
];
const mockApplications = [
  { id: 'app_1', status: 'menunggu', business_name: 'Bandung Lestari Trip', whatsapp: '6281223456789', services: ['pemandu', 'transportasi'], vehicle: 'Mobil', capacity: 6, price_guide_per_hour: 30000, price_transport_per_hour: 50000, min_hours_per_day: 4, applicant: { id: 'u9', name: 'Nadia Putri', email: 'nadia@email.com' }, created_at: '2026-12-11T09:00:00+07:00' },
];
jest.mock('../src/services/ApiService', () => {
  const { toAgent, toApplication } = jest.requireActual('../src/data/agents');
  return {
    adminGetAgents: jest.fn(async () => mockAdminAgents.map(toAgent)),
    adminGetApplications: jest.fn(async () => mockApplications.map(toApplication)),
    adminApproveApplication: jest.fn(async () => ({ application: { ...mockApplications[0], status: 'disetujui' }, agent: { ...mockApplications[0], id: 'agt_baru', name: 'Bandung Lestari Trip', active: true } })),
    adminRejectApplication: jest.fn(async () => ({ ...mockApplications[0], status: 'ditolak' })),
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
  mockDialog.alert.mockClear();
  mockToast.show.mockClear();
  __resetAgents();
});

test('wisatawan: Jelajahi tanpa tab Tempat / Agen', async () => {
  mockAuth.isAdmin = false;
  wrap(<JelajahiScreen navigation={navigation} />);
  await waitFor(() => expect(screen.queryAllByText('Curug Malela').length).toBeGreaterThan(0));
  expect(screen.queryByTestId('linetab-agen')).toBeNull();
  expect(screen.getByPlaceholderText('Cari tempat atau kuliner')).toBeTruthy();
});

test('admin: sapaan admin, tab Agen berisi pengajuan baru lalu agen mitra dengan tarif per jam', async () => {
  mockAuth.isAdmin = true;
  wrap(<JelajahiScreen navigation={navigation} />);
  await waitFor(() => expect(screen.queryAllByText('Curug Malela').length).toBeGreaterThan(0));
  expect(screen.getByText('Halo, Admin')).toBeTruthy();
  expect(screen.getByText('Yuk, kelola aplikasi Bolang!')).toBeTruthy();
  expect(screen.queryByTestId('template-hint')).toBeNull();
  expect(screen.getByPlaceholderText('Cari tempat atau agen')).toBeTruthy();
  fireEvent.press(screen.getByTestId('linetab-agen'));
  await waitFor(() => expect(screen.getByText('3 agen')).toBeTruthy());
  expect(adminGetAgents).toHaveBeenCalledWith('tok');
  expect(screen.queryByText('Curug Malela')).toBeNull();
  // pengajuan baru
  await waitFor(() => expect(screen.getByText('Pengajuan baru')).toBeTruthy());
  expect(screen.getByText('1 menunggu')).toBeTruthy();
  expect(screen.getByText('Bandung Lestari Trip')).toBeTruthy();
  expect(screen.getByText('Diajukan Nadia Putri, nadia@email.com')).toBeTruthy();
  expect(screen.getByText('/ jam, minimal 4 jam per hari')).toBeTruthy();
  // agen mitra
  expect(screen.getAllByText('· Rp80.000/jam').length).toBeGreaterThan(0);
  expect(screen.getByText('· Rp120.000/jam')).toBeTruthy();
  expect(screen.getAllByText('Aktif').length).toBeGreaterThan(0);
  // filter Belum aktif
  fireEvent.press(screen.getByTestId('chip-nonaktif'));
  await waitFor(() => expect(screen.getByText('1 agen')).toBeTruthy());
  expect(screen.getByText('Lembang Bersama')).toBeTruthy();
  expect(screen.queryByText('Kawan Ciwidey Tour')).toBeNull();
  fireEvent.press(screen.getByTestId('agent-row-agt_lembang'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.ADMIN_DETAIL_AGEN, { agentId: 'agt_lembang' });
});

test('admin: Setujui pengajuan langsung, Tolak wajib memilih alasan', async () => {
  mockAuth.isAdmin = true;
  wrap(<JelajahiScreen navigation={navigation} />);
  await waitFor(() => expect(screen.queryAllByText('Curug Malela').length).toBeGreaterThan(0));
  fireEvent.press(screen.getByTestId('linetab-agen'));
  await waitFor(() => expect(screen.getByTestId('application-app_1-approve')).toBeTruthy());

  await act(async () => fireEvent.press(screen.getByTestId('application-app_1-approve')));
  expect(adminApproveApplication).toHaveBeenCalledWith('tok', 'app_1');
  expect(mockToast.show).toHaveBeenCalledWith(expect.objectContaining({ message: 'Bandung Lestari Trip disetujui' }));

  fireEvent.press(screen.getByTestId('application-app_1-reject'));
  expect(screen.getByText('Tolak pengajuan ini?')).toBeTruthy();
  fireEvent.press(screen.getByTestId('reject-application-reason-1'));
  await act(async () => fireEvent.press(screen.getByTestId('reject-application-confirm')));
  expect(adminRejectApplication).toHaveBeenCalledWith('tok', 'app_1', 'Nomor WhatsApp tidak bisa dihubungi');

  fireEvent.press(screen.getByTestId('application-app_1'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.ADMIN_DETAIL_PENGAJUAN, { application: expect.objectContaining({ id: 'app_1' }) });
});

test('admin: Detail Pengajuan menampilkan data usaha (hanya dibaca) dan Setujui / Tolak', async () => {
  mockAuth.isAdmin = true;
  const { toApplication } = jest.requireActual('../src/data/agents');
  wrap(<AdminDetailPengajuanScreen navigation={navigation} route={{ params: { application: toApplication(mockApplications[0]) } }} />);
  expect(screen.getByText(/Diajukan Nadia Putri, nadia@email.com, pada 11 Des 2026/)).toBeTruthy();
  expect(screen.getByDisplayValue('Bandung Lestari Trip')).toBeTruthy();
  expect(screen.getByDisplayValue('0812-2345-6789')).toBeTruthy();
  expect(screen.getByDisplayValue('Rp30.000')).toBeTruthy();
  expect(screen.getByDisplayValue('Rp50.000')).toBeTruthy();
  expect(screen.getByDisplayValue('4 jam')).toBeTruthy();
  expect(screen.getByTestId('input-business-name').props.editable).toBe(false);
  await act(async () => fireEvent.press(screen.getByTestId('btn-approve-application')));
  expect(adminApproveApplication).toHaveBeenCalledWith('tok', 'app_1');
  expect(navigation.goBack).toHaveBeenCalled();
});

test('bukan admin: Detail Agen & Detail Pengajuan terkunci, isi tidak dirender', () => {
  mockAuth.isAdmin = false;
  wrap(<AdminDetailAgenScreen navigation={navigation} route={{ params: { agentId: 'agt_sora' } }} />);
  expect(screen.getByText('Khusus admin tim')).toBeTruthy();
  expect(screen.queryByText('Sora Trip Bandung')).toBeNull();
  expect(screen.queryByTestId('btn-delete-agent')).toBeNull();
  screen.unmount();
  wrap(<AdminDetailPengajuanScreen navigation={navigation} route={{ params: { application: null } }} />);
  expect(screen.getByText('Khusus admin tim')).toBeTruthy();
  expect(screen.queryByTestId('btn-approve-application')).toBeNull();
});

test('admin: Detail Agen menampilkan tarif per jam, bisa dinonaktifkan dan dihapus (tanpa Edit agen)', async () => {
  mockAuth.isAdmin = true;
  wrap(<AdminDetailAgenScreen navigation={navigation} route={{ params: { agentId: 'agt_sora' } }} />);
  await waitFor(() => expect(screen.getByText('Sora Trip Bandung')).toBeTruthy());
  expect(screen.getByText('0812-2345-6789')).toBeTruthy();
  expect(screen.getByTestId('price-total')).toHaveTextContent('Rp80.000');
  expect(screen.getByText('Rp30.000 / jam')).toBeTruthy();
  expect(screen.getByText('Rp50.000 / jam')).toBeTruthy();
  expect(screen.getByText('4 jam')).toBeTruthy();
  expect(screen.queryByTestId('btn-edit-agent')).toBeNull();
  expect(screen.queryByText('Edit agen')).toBeNull();

  fireEvent.press(screen.getByTestId('btn-toggle-agent'));
  expect(mockDialog.alert).toHaveBeenCalledWith('Nonaktifkan agen ini?', expect.any(String), expect.any(Array), { tone: 'danger' });
  await act(() => mockDialog.alert.mock.calls[0][2].find((b) => b.style === 'destructive').onPress());
  expect(updateAgent).toHaveBeenCalledWith('tok', 'agt_sora', { active: false });

  mockDialog.alert.mockClear();
  fireEvent.press(screen.getByTestId('btn-delete-agent'));
  expect(mockDialog.alert).toHaveBeenCalledWith('Hapus agen ini?', expect.stringContaining('Sora Trip Bandung akan dihapus'), expect.any(Array), { tone: 'danger' });
  await act(() => mockDialog.alert.mock.calls[0][2].find((b) => b.style === 'destructive').onPress());
  expect(deleteAgent).toHaveBeenCalledWith('tok', 'agt_sora');
  expect(navigation.goBack).toHaveBeenCalled();
});

test('validasi: pengajuan agen, formulir pesanan, dan catatan pembayaran', () => {
  const ok = { name: 'Sora Trip', contact: '0812-2345-6789', services: ['pemandu', 'transportasi'], vehicleType: 'Mobil', groupSize: '6', priceGuide: '30000', priceTransport: '50000', minHours: '4' };
  expect(validateAgentApplication(ok)).toEqual({});
  expect(Object.keys(validateAgentApplication({ ...ok, name: 'S', contact: '123', services: [] })).sort()).toEqual(['contact', 'name', 'services']);
  expect(validateAgentApplication({ ...ok, minHours: '0' }).minHours).toBeTruthy();
  expect(validateAgentApplication({ ...ok, services: ['pemandu'], vehicleType: '', groupSize: '', priceTransport: '' })).toEqual({});

  const order = { itineraryId: 'it1', people: '4', pickupTime: '07.30', pickupPoint: 'Stasiun Bandung', whatsapp: '0812-3456-7890', note: '' };
  expect(validateOrder(order)).toEqual({});
  expect(Object.keys(validateOrder({ ...order, itineraryId: null, people: '0', pickupTime: '7', whatsapp: '12' })).sort()).toEqual(['itineraryId', 'people', 'pickupTime', 'whatsapp']);

  expect(validatePayment({ agreedPrice: '1160000', status: 'dp', received: '500000' })).toEqual({});
  expect(validatePayment({ agreedPrice: '1160000', status: 'dp', received: '' }).received).toBeTruthy();
  expect(validatePayment({ agreedPrice: '1160000', status: 'lunas', received: '500000' }).received).toBeTruthy();
  expect(validatePayment({ agreedPrice: '', status: 'belum', received: '' }).agreedPrice).toBeTruthy();
});
