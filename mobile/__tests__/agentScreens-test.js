import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import PesanAgenScreen from '../src/screens/PesanAgenScreen';
import AgentOrderSection from '../src/components/AgentOrderSection';
import AgenPesananScreen from '../src/screens/AgenPesananScreen';
import AgenDetailPesananScreen from '../src/screens/AgenDetailPesananScreen';
import ProfilScreen from '../src/screens/ProfilScreen';
import AjukanAgenScreen from '../src/screens/AjukanAgenScreen';
import TemplateScreen, { passesLabel } from '../src/screens/TemplateScreen';
import * as Api from '../src/services/ApiService';
import { ROUTES } from '../src/navigation/routes';

const mockAuth = {
  user: { name: 'Sari Wulandari', email: 'sari.w@email.com', agent_id: null },
  isLoggedIn: true,
  isAdmin: false,
  isAgent: false,
  mode: 'wisatawan',
  setMode: jest.fn(),
  refreshUser: jest.fn(async () => null),
  logout: jest.fn(),
  withAuth: (fn, ...args) => fn('tok', ...args),
};
const mockDialog = { alert: jest.fn() };
const mockToast = { show: jest.fn() };
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../src/context/DialogContext', () => ({ useDialog: () => mockDialog }));
jest.mock('../src/context/ToastContext', () => ({ useToast: () => mockToast, planToast: () => ({}) }));
jest.mock('../src/context/PlanContext', () => ({ usePlan: () => ({ clear: jest.fn() }) }));

const agentRaw = { id: 'agt_sora', name: 'Sora Trip Bandung', services: ['pemandu', 'transportasi'], vehicle: 'Mobil', capacity: 6, price_guide_per_hour: 30000, price_transport_per_hour: 50000, min_hours_per_day: 4, active: true };
const plan = {
  id: 'it1',
  title: null,
  start_date: '2099-11-29',
  days: 2,
  day_plans: [
    { date: '2099-11-29', legs: [{ duration_s: 1800 }], stops: [{ place_snapshot: { id: 'curug-malela', name: 'Curug Malela', category: 'curug' }, arrival_time: '08:30', departure_time: '12:00' }, { place_snapshot: { id: 'tebing-keraton', name: 'Tebing Keraton' }, arrival_time: '13:00', departure_time: '17:30' }] },
    { date: '2099-11-30', legs: [{ duration_s: 0 }], stops: [{ place_snapshot: { id: 'gua-pawon', name: 'Gua Pawon' }, arrival_time: '08:00', departure_time: '13:00' }, { place_snapshot: { id: 'museum-geologi', name: 'Museum Geologi' }, arrival_time: '11:00', departure_time: '13:00' }] },
  ],
};
const baseOrder = {
  id: 'ord_1',
  status: 'menunggu',
  itinerary_id: 'it1',
  itinerary: { id: 'it1', title: 'Curug Malela & 3 tempat lain', start_date: '2099-11-29', days: 2, places: [{ id: 'curug-malela', name: 'Curug Malela', category: 'curug' }, { id: 'gua-pawon', name: 'Gua Pawon' }], meals: [{ id: 'm1', name: 'Pasar Cihapit', cuisine: 'Makanan berat', halal: true }] },
  agent: agentRaw,
  traveler: { name: 'Sari Wulandari' },
  start_date: '2099-11-29',
  people: 4,
  pickup_time: '07:30',
  pickup_point: 'Stasiun Bandung, pintu selatan',
  note: 'Ada 1 orang tua, mohon jalan santai.',
  estimate: { hours: 14.5, rate: 80000, total: 1160000 },
  reason: null,
  payment: { agreed_price: null, status: 'belum', amount_received: 0, note: '' },
  created_at: '2099-11-01T00:00:00Z',
  respond_before: new Date(Date.now() + 23 * 3600 * 1000 - 60000).toISOString(),
};

jest.mock('../src/services/ApiService', () => {
  const { toAgent, toApplication } = jest.requireActual('../src/data/agents');
  return {
    USE_DUMMY: false,
    getAgent: jest.fn(async () => toAgent({ id: 'agt_sora', name: 'Sora Trip Bandung', services: ['pemandu', 'transportasi'], vehicle: 'Mobil', capacity: 6, price_guide_per_hour: 30000, price_transport_per_hour: 50000, min_hours_per_day: 4 })),
    getAgents: jest.fn(async () => []),
    getItineraries: jest.fn(async () => []),
    getItinerary: jest.fn(async () => null),
    createOrder: jest.fn(async () => ({ id: 'ord_new' })),
    getMyOrders: jest.fn(async () => []),
    cancelOrder: jest.fn(async () => ({})),
    getAgentOrders: jest.fn(async () => []),
    getAgentOrder: jest.fn(async () => null),
    acceptOrder: jest.fn(async () => null),
    rejectOrder: jest.fn(async () => null),
    completeOrder: jest.fn(async () => null),
    updateOrderPayment: jest.fn(async () => null),
    getMyAgentApplication: jest.fn(async () => null),
    getMyAgent: jest.fn(async () => toAgent({ id: 'agt_sora', name: 'Sora Trip Bandung', services: ['pemandu'], price_guide_per_hour: 30000 })),
    submitAgentApplication: jest.fn(async (t, body) => toApplication({ ...body, id: 'app_9', status: 'menunggu' })),
    getTemplates: jest.fn(async () => []),
    getPlaces: jest.fn(async () => ({ items: [] })),
    deleteTemplate: jest.fn(),
  };
});

jest.setTimeout(30000);
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = (ui) => render(<SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>);
const nav = () => ({ navigate: jest.fn(), goBack: jest.fn(), dispatch: jest.fn(), addListener: jest.fn(() => () => {}) });

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(mockAuth, { isAdmin: false, isAgent: false, mode: 'wisatawan', user: { name: 'Sari Wulandari', email: 'sari.w@email.com', agent_id: null } });
});

test('Formulir Pesanan: perkiraan biaya dari jam rencana, kirim POST /bookings lalu ke Detail Rencana', async () => {
  Api.getItineraries.mockResolvedValueOnce([plan]);
  Api.getItinerary.mockResolvedValue(plan);
  const navigation = nav();
  wrap(<PesanAgenScreen navigation={navigation} route={{ params: { agentId: 'agt_sora', itineraryId: 'it1' } }} />);
  await waitFor(() => expect(screen.getByText('Curug Malela & 3 tempat lain, 2 hari')).toBeTruthy());
  expect(screen.getByText(/, 29 November 2099$/)).toBeTruthy();
  expect(screen.getByTestId('order-agent-total')).toHaveTextContent('Rp1.160.000');
  expect(screen.getByText(/Perkiraan biaya: Hari 1 pukul 08.00 sampai 17.30 \(9,5 jam\) dan Hari 2 pukul 08.00 sampai 13.00 \(5 jam\)\. Total 14,5 jam × Rp80.000 = Rp1.160.000\. Harga final disepakati dengan agen\./)).toBeTruthy();
  expect(screen.getByText('Nomor ini baru terlihat oleh agen setelah pesanan diterima.')).toBeTruthy();

  fireEvent.press(screen.getByTestId('btn-send-order'));
  expect(Api.createOrder).not.toHaveBeenCalled(); // titik jemput & WhatsApp belum diisi
  fireEvent.changeText(screen.getByTestId('input-pickup-point'), 'Stasiun Bandung, pintu selatan');
  fireEvent.changeText(screen.getByTestId('input-whatsapp'), '0812-3456-7890');
  fireEvent.changeText(screen.getByTestId('input-people'), '4');
  await act(async () => fireEvent.press(screen.getByTestId('btn-send-order')));
  expect(Api.createOrder).toHaveBeenCalledWith('tok', { agent_id: 'agt_sora', itinerary_id: 'it1', people: 4, pickup_time: '07:30', pickup_point: 'Stasiun Bandung, pintu selatan', whatsapp: '0812-3456-7890', note: '' });
  // kembali ke Detail Rencana tanpa menumpuk Pilih Agen & Formulir Pesanan (navigation/itineraryNav)
  const action = navigation.dispatch.mock.calls[0][0]({ routes: [{ name: ROUTES.MAIN }, { name: ROUTES.DETAIL_ITINERARY, params: { id: 'it1' } }, { name: ROUTES.PILIH_AGEN }, { name: ROUTES.PESAN_AGEN }], index: 3 });
  expect(action.payload.routes.map((r) => r.name)).toEqual([ROUTES.MAIN, ROUTES.DETAIL_ITINERARY]);
});

test('Formulir Pesanan: peserta melebihi kapasitas kendaraan tidak dikirim', async () => {
  Api.getItineraries.mockResolvedValueOnce([plan]);
  Api.getItinerary.mockResolvedValue(plan);
  wrap(<PesanAgenScreen navigation={nav()} route={{ params: { agentId: 'agt_sora', itineraryId: 'it1' } }} />);
  await waitFor(() => expect(screen.getByTestId('order-agent-total')).toBeTruthy());
  fireEvent.changeText(screen.getByTestId('input-pickup-point'), 'Stasiun Bandung');
  fireEvent.changeText(screen.getByTestId('input-whatsapp'), '0812-3456-7890');
  fireEvent.changeText(screen.getByTestId('input-people'), '8');
  await act(async () => fireEvent.press(screen.getByTestId('btn-send-order')));
  expect(Api.createOrder).not.toHaveBeenCalled();
  expect(mockDialog.alert).toHaveBeenCalledWith('Peserta melebihi kapasitas', expect.stringContaining('6 orang'), undefined, expect.any(Object));
});

test('Formulir Pesanan: pilihan rencana memakai judul dari nama tempat (GET /itineraries hanya ringkasan)', async () => {
  Api.getItineraries.mockResolvedValueOnce([{ id: 'it1', status: 'draft', start_date: '2099-11-29', days: 2 }]);
  Api.getItinerary.mockResolvedValue(plan);
  wrap(<PesanAgenScreen navigation={nav()} route={{ params: { agentId: 'agt_sora' } }} />);
  await waitFor(() => expect(screen.getByText('Curug Malela & 3 tempat lain, 2 hari')).toBeTruthy());
  fireEvent.press(screen.getByTestId('field-plan'));
  await waitFor(() => expect(screen.getByTestId('plan-it1')).toBeTruthy());
  expect(screen.getAllByText('Curug Malela & 3 tempat lain').length).toBeGreaterThan(0);
  expect(screen.queryByText('Itinerary baru')).toBeNull();
});

test('Formulir Pesanan tanpa rencana tersimpan: arahkan menyusun rencana dulu', async () => {
  wrap(<PesanAgenScreen navigation={nav()} route={{ params: { agentId: 'agt_sora' } }} />);
  await waitFor(() => expect(screen.getByText('Susun rencana dulu')).toBeTruthy());
});

test('Jasa agen di Detail Rencana: menunggu → bisa dibatalkan', async () => {
  Api.getMyOrders.mockResolvedValue([baseOrder]);
  wrap(<AgentOrderSection itinerary={plan} navigation={nav()} />);
  await waitFor(() => expect(screen.getByText('Menunggu')).toBeTruthy());
  expect(screen.getByText('Jasa agen')).toBeTruthy();
  expect(screen.getByText(/Agen menjawab paling lama 24 jam/)).toBeTruthy();
  expect(screen.getByTestId('agent-order-total')).toHaveTextContent('Rp1.160.000');
  fireEvent.press(screen.getByTestId('btn-cancel-order'));
  expect(mockDialog.alert).toHaveBeenCalledWith('Batalkan pesanan?', expect.any(String), expect.any(Array), { tone: 'danger' });
  await act(() => mockDialog.alert.mock.calls[0][2].find((b) => b.style === 'destructive').onPress());
  expect(Api.cancelOrder).toHaveBeenCalledWith('tok', 'ord_1');
});

test('Jasa agen: diterima menampilkan harga disepakati & status bayar, Hubungi agen lewat WhatsApp', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  Api.getMyOrders.mockResolvedValue([{ ...baseOrder, status: 'diterima', agent: { ...agentRaw, whatsapp: '6280000000001' }, payment: { agreed_price: 1160000, status: 'dp', amount_received: 500000, note: '' } }]);
  wrap(<AgentOrderSection itinerary={plan} navigation={nav()} />);
  await waitFor(() => expect(screen.getByText('Diterima')).toBeTruthy());
  expect(screen.getByText('Harga disepakati')).toBeTruthy();
  expect(screen.getByText(/Status saat ini: DP Rp500\.000 sudah diterima agen/)).toBeTruthy();
  fireEvent.press(screen.getByTestId('btn-contact-order'));
  expect(open).toHaveBeenCalledWith('https://wa.me/6280000000001');
  open.mockRestore();
});

test('Jasa agen: ditolak menampilkan alasan dan Pilih agen lain', async () => {
  Api.getMyOrders.mockResolvedValue([{ ...baseOrder, status: 'ditolak', reason: 'Jadwal di tanggal itu sudah penuh' }]);
  const navigation = nav();
  wrap(<AgentOrderSection itinerary={plan} navigation={navigation} />);
  await waitFor(() => expect(screen.getByText('Ditolak')).toBeTruthy());
  expect(screen.getByText('Alasan agen: jadwal di tanggal itu sudah penuh. Rencanamu tetap tersimpan.')).toBeTruthy();
  fireEvent.press(screen.getByTestId('btn-other-agent'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.PILIH_AGEN, expect.objectContaining({ itineraryId: 'it1' }));
});

test('Jasa agen: belum ada pesanan → banner tawaran dengan tarif per jam termurah', async () => {
  const { toAgent } = jest.requireActual('../src/data/agents');
  Api.getMyOrders.mockResolvedValue([]);
  Api.getAgents.mockResolvedValue([toAgent(agentRaw), toAgent({ ...agentRaw, id: 'b', price_guide_per_hour: 40000 })]);
  wrap(<AgentOrderSection itinerary={plan} navigation={nav()} />);
  await waitFor(() => expect(screen.getByText('2 agen mitra, tarif mulai Rp80.000/jam')).toBeTruthy());
});

test('mode Agen · Pesanan masuk: tab Menunggu/Diterima, Terima, Tolak wajib alasan', async () => {
  Api.getAgentOrders.mockResolvedValue([baseOrder, { ...baseOrder, id: 'ord_2', traveler: { name: 'Rizky Pratama' }, people: 2 }, { ...baseOrder, id: 'ord_3', status: 'diterima' }]);
  wrap(<AgenPesananScreen navigation={nav()} />);
  await waitFor(() => expect(screen.getByText('Menunggu (2)')).toBeTruthy());
  expect(screen.getByText('Diterima (1)')).toBeTruthy();
  expect(screen.getByText('2 pesanan menunggu jawabanmu')).toBeTruthy();
  expect(screen.getByText('Rizky Pratama')).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByTestId('order-ord_1-accept')));
  expect(Api.acceptOrder).toHaveBeenCalledWith('tok', 'ord_1');
  fireEvent.press(screen.getByTestId('order-ord_2-reject'));
  expect(screen.getByText('Tolak pesanan ini?')).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByTestId('reject-order-confirm')));
  expect(Api.rejectOrder).toHaveBeenCalledWith('tok', 'ord_2', 'Jadwal di tanggal itu sudah penuh');
});

test('mode Agen · Detail Pesanan menunggu: nomor wisatawan disembunyikan', async () => {
  Api.getAgentOrder.mockResolvedValue(baseOrder);
  wrap(<AgenDetailPesananScreen navigation={nav()} route={{ params: { id: 'ord_1', order: baseOrder } }} />);
  expect(screen.getByText('Pesanan dari Sari Wulandari')).toBeTruthy();
  expect(screen.getByText(/Menunggu jawabanmu, sisa 23 jam/)).toBeTruthy();
  expect(screen.getByText('Stasiun Bandung, pintu selatan')).toBeTruthy();
  expect(screen.getByText('4 orang')).toBeTruthy();
  expect(screen.getByText('07.30')).toBeTruthy();
  expect(screen.getByText('Pasar Cihapit')).toBeTruthy();
  expect(screen.getByText('Nomor WhatsApp wisatawan terlihat setelah kamu menerima pesanan.')).toBeTruthy();
  expect(screen.getByText(/14,5 jam × Rp80\.000 = Rp1\.160\.000/)).toBeTruthy();
  expect(screen.queryByTestId('payment')).toBeNull();
  expect(screen.getByTestId('btn-accept-order')).toBeTruthy();
});

test('mode Agen · Detail Pesanan diterima: WhatsApp terlihat, Edit Pembayaran lalu Simpan', async () => {
  const accepted = { ...baseOrder, status: 'diterima', traveler: { name: 'Sari Wulandari', whatsapp: '6281234567890' }, payment: { agreed_price: 1160000, status: 'dp', amount_received: 500000, note: '' } };
  Api.getAgentOrder.mockResolvedValue(accepted);
  Api.updateOrderPayment.mockResolvedValue({ ...accepted, payment: { agreed_price: 1160000, status: 'lunas', amount_received: 1160000, note: 'Lunas tunai' } });
  wrap(<AgenDetailPesananScreen navigation={nav()} route={{ params: { id: 'ord_1', order: accepted } }} />);
  expect(screen.getByText(/WhatsApp wisatawan: 0812-3456-7890/)).toBeTruthy();
  expect(screen.getByText('DP')).toBeTruthy();
  expect(screen.getByText('Rp500.000')).toBeTruthy();
  fireEvent.press(screen.getByTestId('btn-pay-edit'));
  expect(screen.getByDisplayValue('Rp1.160.000')).toBeTruthy();
  fireEvent.press(screen.getByTestId('chip-lunas'));
  fireEvent.changeText(screen.getByTestId('input-received'), '1160000');
  fireEvent.changeText(screen.getByTestId('input-pay-note'), 'Lunas tunai');
  await act(async () => fireEvent.press(screen.getByTestId('btn-pay-save')));
  expect(Api.updateOrderPayment).toHaveBeenCalledWith('tok', 'ord_1', { agreed_price: 1160000, status: 'lunas', amount_received: 1160000, note: 'Lunas tunai' });
  await waitFor(() => expect(screen.getByText('Lunas')).toBeTruthy());
});

test('Profil pengguna biasa: ajakan jadi mitra agen → Ajukan jadi agen', async () => {
  const navigation = nav();
  wrap(<ProfilScreen navigation={navigation} />);
  await waitFor(() => expect(screen.getByText('Punya usaha jasa wisata?')).toBeTruthy());
  expect(screen.getByText('Wisatawan')).toBeTruthy();
  fireEvent.press(screen.getByTestId('become-agent'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.AJUKAN_AGEN, undefined);
});

test('Profil: pengajuan sedang ditinjau / ditolak tampil dengan alasannya', async () => {
  const { toApplication } = jest.requireActual('../src/data/agents');
  Api.getMyAgentApplication.mockResolvedValueOnce(toApplication({ id: 'a', status: 'menunggu', business_name: 'Sora Trip Bandung', services: ['pemandu'] }));
  wrap(<ProfilScreen navigation={nav()} />);
  await waitFor(() => expect(screen.getByText(/Pengajuan Sora Trip Bandung sedang ditinjau admin, biasanya 1-2 hari kerja/)).toBeTruthy());
  expect(screen.queryByText('Punya usaha jasa wisata?')).toBeNull();
  screen.unmount();
  Api.getMyAgentApplication.mockResolvedValueOnce(toApplication({ id: 'a', status: 'ditolak', reason: 'Data usaha belum lengkap', business_name: 'Sora Trip Bandung', services: ['pemandu'] }));
  const navigation = nav();
  wrap(<ProfilScreen navigation={navigation} />);
  await waitFor(() => expect(screen.getByText(/Alasan: Data usaha belum lengkap/)).toBeTruthy());
  fireEvent.press(screen.getByTestId('btn-reapply'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.AJUKAN_AGEN, { previous: expect.objectContaining({ status: 'ditolak' }) });
});

test('Profil akun agen: peran Wisatawan, Agen; pilihan mode; Data usaha di mode Agen', async () => {
  Object.assign(mockAuth, { isAgent: true, mode: 'agen', user: { name: 'Sari Wulandari', email: 'sari.w@email.com', agent_id: 'agt_sora' } });
  const navigation = nav();
  wrap(<ProfilScreen navigation={navigation} />);
  expect(screen.getByText('Wisatawan, Agen')).toBeTruthy();
  expect(screen.getByText('Mode')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('Data usaha: Sora Trip Bandung')).toBeTruthy());
  expect(screen.queryByText('Punya usaha jasa wisata?')).toBeNull();
  fireEvent.press(screen.getByTestId('seg-wisatawan'));
  expect(mockAuth.setMode).toHaveBeenCalledWith('wisatawan');
  fireEvent.press(screen.getByTestId('menu-business'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.AJUKAN_AGEN, { view: 'agent' });
});

test('Ajukan jadi agen: tarif per jam + minimal jam, kirim POST /agent-applications (isian AgentIn)', async () => {
  wrap(<AjukanAgenScreen navigation={nav()} route={{ params: {} }} />);
  expect(screen.getByText(/Pengajuan menggunakan akun sari\.w@email\.com\. Setelah disetujui admin/)).toBeTruthy();
  expect(screen.queryByText(/template/i)).toBeNull();
  fireEvent.changeText(screen.getByTestId('input-business-name'), 'Sora Trip Bandung');
  fireEvent.changeText(screen.getByTestId('input-business-contact'), '0812-2345-6789');
  fireEvent.changeText(screen.getByTestId('input-business-vehicle'), 'Mobil');
  fireEvent.changeText(screen.getByTestId('input-business-capacity'), '6');
  fireEvent.changeText(screen.getByTestId('input-business-price-guide'), '30000');
  fireEvent.changeText(screen.getByTestId('input-business-price-transport'), '50000');
  expect(screen.getByDisplayValue('Rp30.000')).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByTestId('btn-send-application')));
  expect(Api.submitAgentApplication).toHaveBeenCalledWith('tok', {
    name: 'Sora Trip Bandung',
    whatsapp: '0812-2345-6789',
    services: ['pemandu', 'transportasi'],
    vehicle: 'Mobil',
    capacity: 6,
    price_guide_per_hour: 30000,
    price_transport_per_hour: 50000,
    min_hours: 4,
  });
  expect(mockDialog.alert).toHaveBeenCalledWith('Pengajuan terkirim', expect.any(String), expect.any(Array), expect.any(Object));
});

test('Template (Revisi): tanpa rute unggulan mitra, dicari lewat nama tempat yang dilewati', async () => {
  Api.getPlaces.mockResolvedValue({ items: [{ id: 'curug-dago', name: 'Curug Dago' }, { id: 'tebing-keraton', name: 'Tebing Keraton' }, { id: 'gua-pawon', name: 'Gua Pawon' }] });
  Api.getTemplates.mockResolvedValue([
    { id: 't1', days: 1, place_ids: ['curug-dago', 'tebing-keraton'] },
    { id: 't2', days: 2, place_ids: ['gua-pawon'], featured: true, partner_label: 'Mitra' },
  ]);
  wrap(<TemplateScreen navigation={nav()} />);
  await waitFor(() => expect(screen.getByText('Curug Dago & Tebing Keraton')).toBeTruthy());
  expect(screen.queryByText('Rute unggulan mitra')).toBeNull();
  expect(screen.getByText('Lewat Curug Dago, Tebing Keraton')).toBeTruthy();
  expect(screen.getByText('1 hari, 2 tempat')).toBeTruthy();
  fireEvent.changeText(screen.getByTestId('search-template'), 'pawon');
  await waitFor(() => expect(screen.queryByText('Curug Dago & Tebing Keraton')).toBeNull());
  expect(screen.getByText('Gua Pawon')).toBeTruthy();
  expect(passesLabel(['A', 'B', 'C', 'D'])).toBe('Lewat A, B, C, dan 1 lainnya');
});

test('Template berisi kuliner (meals): tampil di pop-up dan ikut ke rencana saat dipakai', async () => {
  Api.getPlaces.mockResolvedValue({ items: [{ id: 'curug-dago', name: 'Curug Dago' }, { id: 'tebing-keraton', name: 'Tebing Keraton' }] });
  Api.getTemplates.mockResolvedValue([
    { id: 't1', days: 1, place_ids: ['curug-dago', 'tebing-keraton'], meals: [{ xplore_id: 21, name: 'Pasar Cihapit', food_type: 'makanan_berat', day: 1, after_place_id: 'curug-dago', visit_min: 45 }] },
  ]);
  const navigation = nav();
  wrap(<TemplateScreen navigation={navigation} />);
  await waitFor(() => expect(screen.getByText('Curug Dago & Tebing Keraton')).toBeTruthy());
  fireEvent.press(screen.getByTestId('template-t1'));
  expect(screen.getByTestId('template-food-21')).toBeTruthy();
  expect(screen.getByText('Pasar Cihapit')).toBeTruthy();
  expect(screen.getByText('Kuliner · Makanan berat')).toBeTruthy();
  fireEvent.press(screen.getByTestId('btn-use-template'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.BUAT_ITINERARY, {
    prefill: expect.objectContaining({ place_ids: ['curug-dago', 'tebing-keraton'], foods: [expect.objectContaining({ id: 21, xplore_id: 21, name: 'Pasar Cihapit', cuisine: 'Makanan berat' })] }),
  });
});