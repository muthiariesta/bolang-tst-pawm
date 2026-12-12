import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import PilihAgenScreen from '../src/screens/PilihAgenScreen';
import { toAgent, toApplicationBody, toApplication, agentFormValues, formatWhatsapp } from '../src/data/agents';
import { contactAgent, getAgents } from '../src/services/ApiService';
import { formatRupiah } from '../src/utils/format';
import { dayHoursFromItinerary, dayHoursFromEstimate, estimateSentence, formatHours, orderEstimate, activeOrderFor } from '../src/utils/agentOrder';
import { ROUTES } from '../src/navigation/routes';

const mockDialog = { alert: jest.fn() };
const mockAuth = { token: 'tok', isLoggedIn: true, user: { name: 'Sari', agent_id: null }, withAuth: (fn, ...args) => fn('tok', ...args) };
jest.mock('../src/context/DialogContext', () => ({ useDialog: () => mockDialog }));
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => mockAuth }));

const mockApiAgents = [
  { id: 'agt_sora', name: 'Sora Trip Bandung', services: ['pemandu', 'transportasi'], vehicle: 'Mobil', capacity: 6, price_guide_per_hour: 30000, price_transport_per_hour: 50000, min_hours_per_day: 4, active: true },
  { id: 'agt_parahyangan', name: 'Parahyangan Jelajah', services: ['pemandu', 'transportasi'], vehicle: 'Mobil', capacity: 7, price_guide_per_hour: 35000, price_transport_per_hour: 55000, min_hours_per_day: 4, active: true },
  { id: 'agt_pemandu', name: 'Pemandu Dago', services: ['pemandu'], vehicle: null, capacity: null, price_guide_per_hour: 40000, price_transport_per_hour: null, min_hours_per_day: 3, active: true },
];
jest.mock('../src/services/ApiService', () => {
  const { toAgent: map } = jest.requireActual('../src/data/agents');
  return {
    getAgents: jest.fn(async () => mockApiAgents.map(map)),
    getItinerary: jest.fn(async () => null),
    contactAgent: jest.fn(async (token, id) => ({ agent_id: id, message: 'Halo', whatsapp_url: 'https://wa.me/6280000000001?text=Halo' })),
  };
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

const itinerary = {
  id: 'it1',
  start_date: '2026-11-29',
  days: 2,
  day_plans: [
    { date: '2026-11-29', legs: [{ duration_s: 1800 }], stops: [{ place_snapshot: { id: 'a' }, arrival_time: '08:30', start_time: '08:30', departure_time: '12:00' }, { place_snapshot: { id: 'b' }, arrival_time: '13:00', departure_time: '17:30' }] },
    { date: '2026-11-30', legs: [{ duration_s: 0 }], stops: [{ place_snapshot: { id: 'c' }, arrival_time: '08:00', departure_time: '13:00' }] },
  ],
};

test('formatRupiah memakai titik ribuan', () => {
  expect(formatRupiah(700000)).toBe('Rp700.000');
  expect(formatRupiah(1160000)).toBe('Rp1.160.000');
  expect(formatRupiah(0)).toBe('Rp0');
});

test('toAgent memetakan tarif per jam, minimal jam, dan label layanan', () => {
  const a = toAgent({ ...mockApiAgents[0], whatsapp: '6281223456789' });
  expect(a).toEqual(expect.objectContaining({ id: 'agt_sora', initials: 'ST', priceGuideHour: 30000, priceTransportHour: 50000, ratePerHour: 80000, minHours: 4, whatsapp: '6281223456789' }));
  expect(a.vehicle).toBe('Pemandu + mobil 6 kursi');
  expect(formatWhatsapp(a.whatsapp)).toBe('0812-2345-6789');
  const guide = toAgent(mockApiAgents[2]);
  expect(guide.ratePerHour).toBe(40000);
  expect(guide.vehicle).toBe('Pemandu');
  expect(toAgent({ id: 'x', name: 'Lama', services: ['pemandu'], price_guide_per_day: 240000 }).ratePerHour).toBe(30000);
  expect(toAgent({ id: 'x', name: 'Lama', services: ['pemandu'], price_guide_per_hour: 30000, min_hours_per_day: 6 }).minHours).toBe(6); // nama field lama tetap terbaca
});

test('pengajuan agen: isian form → body API → bentuk layar', () => {
  const v = { name: ' Sora ', contact: '0812-2345-6789', services: ['pemandu'], vehicleType: 'Mobil', groupSize: '4', priceGuide: '30000', priceTransport: '50000', minHours: '4' };
  expect(toApplicationBody(v)).toEqual({ name: 'Sora', whatsapp: '0812-2345-6789', services: ['pemandu'], vehicle: null, capacity: null, price_guide_per_hour: 30000, price_transport_per_hour: null, min_hours: 4 });
  const app = toApplication({ id: 'app_1', status: 'ditolak', reason: 'Data usaha belum lengkap', business_name: 'Sora', whatsapp: '6281223456789', services: ['pemandu'], price_guide_per_hour: 30000, min_hours_per_day: 4, applicant: { name: 'Sari' } });
  expect(app).toEqual(expect.objectContaining({ name: 'Sora', status: 'ditolak', reason: 'Data usaha belum lengkap', ratePerHour: 30000 }));
  expect(agentFormValues(app)).toEqual(expect.objectContaining({ name: 'Sora', contact: '0812-2345-6789', priceGuide: '30000', minHours: '4' }));
});

test('jam per hari dari jadwal: berangkat (tiba − perjalanan ruas pertama) sampai selesai stop terakhir', () => {
  expect(dayHoursFromItinerary(itinerary)).toEqual([
    { day: 1, date: '2026-11-29', start: '08:00', end: '17:30', hours: 9.5 },
    { day: 2, date: '2026-11-30', start: '08:00', end: '13:00', hours: 5 },
  ]);
  expect(dayHoursFromEstimate({ totalMin: 900, days: 2, maxHours: 10 }).map((d) => d.hours)).toEqual([7.5, 7.5]);
  expect(dayHoursFromEstimate({ totalMin: 1800, days: 1, maxHours: 10 })[0].hours).toBe(10); // dibatasi batas jam harian
});

test('perkiraan biaya = jam setiap hari × tarif per jam; hari pendek dihitung minimal jam agen', () => {
  const sora = toAgent(mockApiAgents[0]);
  const days = dayHoursFromItinerary(itinerary);
  const est = orderEstimate(sora, days);
  expect(est).toEqual(expect.objectContaining({ billedHours: 14.5, rate: 80000, total: 1160000 }));
  expect(estimateSentence(est)).toBe('Hari 1 pukul 08.00 sampai 17.30 (9,5 jam) dan Hari 2 pukul 08.00 sampai 13.00 (5 jam). Total 14,5 jam × Rp80.000 = Rp1.160.000.');
  const short = orderEstimate(sora, [{ day: 1, start: '08:00', end: '10:00', hours: 2 }]);
  expect(short.billedHours).toBe(4);
  expect(estimateSentence(short)).toContain('(2 jam, dihitung minimal 4 jam)');
  expect(formatHours(14.5)).toBe('14,5');
});

test('pesanan aktif untuk rencana: yang terbaru dan bukan yang dibatalkan', () => {
  const orders = [
    { id: 'o1', itinerary_id: 'it1', status: 'dibatalkan', created_at: '2026-12-10' },
    { id: 'o2', itinerary_id: 'it1', status: 'ditolak', created_at: '2026-12-09' },
    { id: 'o3', itinerary_id: 'it2', status: 'menunggu', created_at: '2026-12-11' },
  ];
  expect(activeOrderFor(orders, 'it1').id).toBe('o2');
  expect(activeOrderFor(orders, 'it9')).toBeNull();
});

test('Pilih Agen: tarif per jam, perkiraan dari jam rencana, Termurah, lalu Hubungi & Pesan', async () => {
  const navigation = { goBack: jest.fn(), navigate: jest.fn() };
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  const dayHours = dayHoursFromItinerary(itinerary);
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <PilihAgenScreen navigation={navigation} route={{ params: { startDate: '2026-11-29', days: 2, dayHours } }} />
    </SafeAreaProvider>,
  );
  await waitFor(() => expect(screen.getByText('2 agen mitra bisa kamu pesan')).toBeTruthy());
  expect(getAgents).toHaveBeenCalledWith();
  expect(screen.queryByText('Pemandu Dago')).toBeNull();
  expect(screen.getByText('Rp80.000/jam, min. 4 jam')).toBeTruthy();
  expect(screen.getByText('Pemandu + mobil 6 kursi')).toBeTruthy();
  expect(screen.getByTestId('agent-agt_sora-total')).toHaveTextContent('Rp1.160.000');
  expect(screen.getByTestId('agent-agt_parahyangan-total')).toHaveTextContent('Rp1.305.000');
  expect(screen.getAllByText('Termurah')).toHaveLength(1);
  expect(screen.queryByText('Pilih')).toBeNull(); // tombol Pilih diganti Pesan

  fireEvent.press(screen.getByTestId('service-transportasi'));
  expect(screen.getByText('Pemandu Dago')).toBeTruthy();

  fireEvent.press(screen.getByTestId('agent-agt_sora-order'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.PESAN_AGEN, expect.objectContaining({ agentId: 'agt_sora', dayHours }));

  fireEvent.press(screen.getByTestId('agent-agt_sora-contact'));
  await waitFor(() => expect(open).toHaveBeenCalledWith('https://wa.me/6280000000001?text=Halo'));
  expect(contactAgent).toHaveBeenCalledWith('tok', 'agt_sora', { itinerary_id: undefined });
  open.mockRestore();
});

test('Pilih Agen: tamu diminta masuk sebelum memesan', async () => {
  mockAuth.isLoggedIn = false;
  mockDialog.alert.mockClear();
  const navigation = { goBack: jest.fn(), navigate: jest.fn() };
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <PilihAgenScreen navigation={navigation} route={{ params: { days: 1 } }} />
    </SafeAreaProvider>,
  );
  await waitFor(() => expect(screen.getByTestId('agent-agt_sora-order')).toBeTruthy());
  fireEvent.press(screen.getByTestId('agent-agt_sora-order'));
  expect(mockDialog.alert).toHaveBeenCalledWith('Masuk dulu', expect.any(String), expect.any(Array), expect.any(Object));
  expect(navigation.navigate).not.toHaveBeenCalledWith(ROUTES.PESAN_AGEN, expect.anything());
  mockAuth.isLoggedIn = true;
});
