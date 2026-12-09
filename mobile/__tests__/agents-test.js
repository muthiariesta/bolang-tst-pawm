// Agen untuk wisatawan (Figma 57 · Pilih Agen Wisata): data dari GET /agents (urut harga termurah),
// Hubungi lewat POST /agents/{id}/contact.
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import PilihAgenScreen from '../src/screens/PilihAgenScreen';
import { toAgent, toAgentBody, pricePerPerson, formatWhatsapp } from '../src/data/agents';
import { contactAgent, getAgents } from '../src/services/ApiService';
import { formatRupiah } from '../src/utils/format';
import { ROUTES } from '../src/navigation/routes';

const mockDialog = { alert: jest.fn() };
jest.mock('../src/context/DialogContext', () => ({ useDialog: () => mockDialog }));
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ token: 'tok' }) }));

// Bentuk respons GET /agents (tanpa nomor WhatsApp)
const mockApiAgents = [
  { id: 'agt_parahyangan', name: 'Parahyangan Jelajah', services: ['pemandu', 'transportasi'], vehicle: 'Mobil', capacity: 4, price_guide_per_day: 300000, price_transport: 450000 },
  { id: 'agt_sora', name: 'Sora Trip Bandung', services: ['pemandu', 'transportasi'], vehicle: 'Mobil', capacity: 4, price_guide_per_day: 250000, price_transport: 450000 },
  { id: 'agt_pemandu', name: 'Pemandu Dago', services: ['pemandu'], vehicle: null, capacity: null, price_guide_per_day: 200000, price_transport: null },
];
jest.mock('../src/services/ApiService', () => {
  const { toAgent: map } = jest.requireActual('../src/data/agents');
  return {
    getAgents: jest.fn(async () => mockApiAgents.map(map)),
    contactAgent: jest.fn(async (token, id) => ({ agent_id: id, message: 'Halo', whatsapp_url: `https://wa.me/6280000000001?text=Halo` })),
  };
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

test('formatRupiah memakai titik ribuan', () => {
  expect(formatRupiah(700000)).toBe('Rp700.000');
  expect(formatRupiah(1150000)).toBe('Rp1.150.000');
  expect(formatRupiah(0)).toBe('Rp0');
});

test('toAgent memetakan field API ke bentuk layar', () => {
  const a = toAgent({ ...mockApiAgents[1], whatsapp: '6281223456789' });
  expect(a).toEqual(expect.objectContaining({ id: 'agt_sora', initials: 'ST', vehicleType: 'Mobil', groupSize: 4, priceGuide: 250000, priceTransport: 450000, priceGroup: 700000, whatsapp: '6281223456789' }));
  expect(a.vehicle).toBe('Pemandu + mobil 4 orang');
  expect(pricePerPerson(a)).toBe(175000);
  expect(formatWhatsapp(a.whatsapp)).toBe('0812-2345-6789');
  const guide = toAgent(mockApiAgents[2]);
  expect(guide.priceGroup).toBe(200000);
  expect(guide.vehicle).toBe('Pemandu');
});

test('toAgentBody: field layanan yang tidak dipilih dikirim null', () => {
  const v = { name: ' Sora ', contact: '0812-2345-6789', services: ['pemandu'], vehicleType: 'Mobil', groupSize: '4', priceGuide: '250000', priceTransport: '450000' };
  expect(toAgentBody(v)).toEqual({ name: 'Sora', whatsapp: '0812-2345-6789', services: ['pemandu'], vehicle: null, capacity: null, price_guide_per_day: 250000, price_transport: null });
});

test('Pilih Agen: daftar dari API sesuai urutan server, Pilih & Hubungi', async () => {
  const navigation = { goBack: jest.fn(), popTo: jest.fn() };
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <PilihAgenScreen navigation={navigation} route={{ params: { placeIds: ['curug-dago'], routeTitle: 'Curug Dago', days: 1, startDate: '2026-11-29' } }} />
    </SafeAreaProvider>,
  );
  // default: pemandu & transportasi → agen khusus pemandu tidak tampil
  await waitFor(() => expect(screen.getByText('2 agen menawarkan rute ini')).toBeTruthy());
  expect(getAgents).toHaveBeenCalledWith();
  expect(screen.queryByText('Pemandu Dago')).toBeNull();
  expect(screen.queryByText('Paling cocok')).toBeNull();

  fireEvent.press(screen.getByTestId('service-transportasi'));
  expect(screen.getByText('Pemandu Dago')).toBeTruthy();

  fireEvent.press(screen.getByTestId('agent-agt_sora-select'));
  expect(navigation.popTo).toHaveBeenCalledWith(ROUTES.BUAT_ITINERARY, { agentId: 'agt_sora' }, { merge: true });

  fireEvent.press(screen.getByTestId('agent-agt_sora-contact'));
  await waitFor(() => expect(open).toHaveBeenCalledWith('https://wa.me/6280000000001?text=Halo'));
  expect(contactAgent).toHaveBeenCalledWith('tok', 'agt_sora');
  open.mockRestore();
});
