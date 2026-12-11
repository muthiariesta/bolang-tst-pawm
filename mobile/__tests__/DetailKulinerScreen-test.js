import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Linking } from 'react-native';
import DetailKulinerScreen from '../src/screens/DetailKulinerScreen';
import { ROUTES } from '../src/navigation/routes';

const mockPlan = { foods: [], isFoodSelected: (id) => mockPlan.foods.some((f) => f.id === id), toggleFood: jest.fn(), count: 0 };
const mockToast = { show: jest.fn() };
jest.mock('../src/context/PlanContext', () => ({ usePlan: () => mockPlan }));
jest.mock('../src/context/ToastContext', () => ({ useToast: () => mockToast, planToast: (p, adding, n) => ({ message: p.name, adding, n }) }));
jest.mock('../src/context/LocationContext', () => ({ useLocation: () => ({ isLive: false, originLabel: 'Alun-Alun', distanceTo: () => 811 }) }));
jest.mock('../src/services/ApiService', () => ({ getPlaces: jest.fn(async () => ({ items: [] })), getFoodDetail: jest.fn(async () => null) }));
const Api = require('../src/services/ApiService');
jest.mock('../src/components/InteractiveMap', () => () => null);

const food = { id: 21, name: 'Pasar Cihapit', cuisine: 'Makanan berat', open_now: true, closes_at: '16:00', lat: -6.9, lon: 107.62 };
const navigation = { navigate: jest.fn(), goBack: jest.fn(), push: jest.fn() };
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const renderScreen = (f = food) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DetailKulinerScreen navigation={navigation} route={{ params: { food: f } }} />
    </SafeAreaProvider>,
  );

beforeEach(() => {
  mockPlan.foods = [];
  jest.clearAllMocks();
});

test('tombol bawah "Tambah ke rencana" memasukkan tempat makan ke rencana', () => {
  renderScreen();
  expect(screen.queryByText('Petunjuk arah')).toBeNull();
  expect(screen.queryByText(/Data kuliner dari Bandung Xplore/)).toBeNull();
  expect(screen.getByText('Hari ini')).toBeTruthy(); // status hari ini di bilah bawah
  expect(screen.getByTestId('stat-hours')).toBeTruthy();
  fireEvent.press(screen.getByTestId('btn-food-add'));
  expect(mockPlan.toggleFood).toHaveBeenCalledWith(food);
  expect(mockToast.show).toHaveBeenCalled();
});

test('sudah dipilih: tombol berubah jadi "Lihat rencana" ke Buat Itinerary', () => {
  mockPlan.foods = [food];
  mockPlan.count = 3;
  renderScreen();
  fireEvent.press(screen.getByText('Lihat rencana (3)'));
  expect(navigation.navigate).toHaveBeenCalledWith(ROUTES.BUAT_ITINERARY);
  mockPlan.count = 0;
});

test('tombol rute bulat membuka petunjuk arah di Maps', () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  renderScreen();
  fireEvent.press(screen.getByLabelText('Petunjuk rute ke tempat makan ini'));
  expect(open).toHaveBeenCalledWith(expect.stringContaining('maps/dir'));
});

test('tingkat harga dari price_level 1-4 ditampilkan sebagai kata, bukan "RpRp"', () => {
  const { priceLabel } = require('../src/screens/DetailKulinerScreen');
  expect([1, 2, 3, 4].map(priceLabel)).toEqual(['Murah', 'Sedang', 'Agak mahal', 'Mahal']);
  expect(priceLabel(null)).toBe('–');
  expect(priceLabel(9)).toBe('Mahal');
});

test('seluruh isi API kuliner tampil: jam buka, info sebelum datang, menu, tentang tempat', () => {
  const full = {
    id: 33,
    name: 'Braga Culinary Night',
    cuisine: 'Sentra kuliner',
    open_now: true,
    open_time: '17:00',
    close_time: '23:59',
    open_days: ['fri', 'sat', 'sun'],
    peak_hint: 'Ramai pukul 18.30 sampai 21.00.',
    price_level: 2,
    visit_duration_min: 90,
    ticket_price: 0,
    parking: 'Parkir terbatas, hanya untuk sekitar 60 motor.',
    rain_friendly: false,
    halal: 'sebagian',
    signature_menu: ['Sate', 'Kopi'],
    description: 'Pasar kuliner malam di Braga',
    address: 'Jl. Braga, Sumur Bandung',
    lat: -6.917,
    lon: 107.609,
  };
  renderScreen(full);
  expect(screen.getByText('Sedang')).toBeTruthy();
  expect(screen.getByText('90 mnt')).toBeTruthy();
  expect(screen.getByText('Gratis')).toBeTruthy();
  expect(screen.getByText('Info sebelum datang')).toBeTruthy();
  expect(screen.getByText('Ramai pukul 18.30 sampai 21.00.')).toBeTruthy();
  expect(screen.getByText('Buka Jumat sampai Minggu. Tutup Senin sampai Kamis.')).toBeTruthy();
  expect(screen.getByText('Parkir terbatas, hanya untuk sekitar 60 motor.')).toBeTruthy();
  expect(screen.getByText(/kurang nyaman saat hujan/)).toBeTruthy();
  expect(screen.getByText(/Tidak semua menu halal/)).toBeTruthy();
  expect(screen.getByText('Sate')).toBeTruthy();
  expect(screen.getByText('Pasar kuliner malam di Braga. Alamat: Jl. Braga, Sumur Bandung.')).toBeTruthy();
});

test('utils/food: jam buka hari ini dan hari buka dibaca dari beberapa bentuk field', () => {
  const { hoursSummary, openDaysSentence, ticketLabel } = require('../src/utils/food');
  const friday = new Date(2026, 11, 11); // Jumat
  const monday = new Date(2026, 11, 14);
  const f = { open_time: '17.00', close_time: '23:59', open_days: 'fri,sat,sun', open_now: true };
  expect(hoursSummary(f, friday)).toEqual(expect.objectContaining({ value: 'Buka 17.00 sampai 23.59', label: 'Buka sampai larut malam', short: 'Buka 17.00' }));
  expect(hoursSummary(f, monday).value).toBe('Tutup hari ini');
  expect(openDaysSentence({ opening_hours: { mon: ['08:00', '16:00'], tue: null, wed: null, thu: null, fri: null, sat: null, sun: null } })).toBe('Buka Senin. Tutup Selasa sampai Minggu.');
  expect(ticketLabel({ ticket_price: 15000 })).toBe('Rp15.000');
  expect(ticketLabel({})).toBeNull();
});

// Contoh asli GET /places/25 Bandung Xplore (PlaceOut)
const braga = {
  id: 25, slug: 'braga-culinary-night', name: 'Braga Culinary Night', category: 'kuliner',
  description: 'Pasar kuliner malam di Braga, menu campuran (tidak semua halal).', address: 'Jl. Braga, Sumur Bandung',
  lat: -6.916, lon: 107.6093, open_time: '17:00', close_time: '23:59', closed_days: [0, 1, 2, 3],
  peak_hours: { weekday: [['18:30', '21:00']], weekend: [['18:00', '23:00']] },
  parking: { type: 'terbatas', capacity: 60, vehicle: 'motor' },
  rain_friendly: false, halal: false, avg_visit_minutes: 90, ticket_price: 0, food_type: 'sentra_kuliner', price_level: 2,
  signature_menu: ['sate', 'kopi', 'aneka jajanan'], is_open_now: true, is_peak_now: true, open_late: true, zone: 'kota',
  peak_hint: 'sedang jam ramai sampai 21.00',
  photo: { url: 'https://upload.wikimedia.org/x.jpg', credit: 'RasyaAbhirama13', license: 'CC BY-SA 4.0' },
};

test('ringkasan /context/food dilengkapi detail Bandung Xplore: kotak lama kunjungan & tiket, tentang tempat', async () => {
  Api.getFoodDetail.mockResolvedValueOnce(braga);
  const summary = { id: 25, name: 'Braga Culinary Night', cuisine: 'Sentra kuliner', distance_m: 600, open_now: true, halal: false, price_level: 2, lat: -6.916, lon: 107.6093 };
  renderScreen(summary);
  expect(Api.getFoodDetail).toHaveBeenCalledWith(25);
  await waitFor(() => expect(screen.getByTestId('stat-visit')).toBeTruthy());
  expect(screen.getByText('90 mnt')).toBeTruthy();
  expect(screen.getByText('Lama kunjungan')).toBeTruthy();
  expect(screen.getByText('Gratis')).toBeTruthy();
  expect(screen.getByText('Tiket masuk')).toBeTruthy();
  expect(screen.getByText('Rp25–50 rb per orang')).toBeTruthy();
  expect(screen.getByTestId('food-about')).toHaveTextContent('Pasar kuliner malam di Braga, menu campuran (tidak semua halal). Alamat: Jl. Braga, Sumur Bandung.');
  expect(screen.queryByText(/RasyaAbhirama13/)).toBeNull(); // tanpa keterangan foto
  expect(screen.getByText('Sedang ramai')).toBeTruthy();
  expect(screen.queryByText('Buka sampai malam')).toBeNull(); // open_late tidak dipakai
  expect(screen.getByText('Sedang jam ramai sampai 21.00.')).toBeTruthy(); // hanya peak_hint, peak_hours tidak dipakai
  expect(screen.queryByText(/hari kerja/)).toBeNull();
  expect(screen.getByText('Buka Jumat sampai Minggu. Tutup Senin sampai Kamis.')).toBeTruthy();
  expect(screen.getByText('Parkir terbatas untuk motor, sekitar 60 kendaraan.')).toBeTruthy();
  expect(screen.getByText('Tidak semua menu halal. Tanyakan langsung ke penjual.')).toBeTruthy();
  expect(screen.getByText('aneka jajanan')).toBeTruthy();
  // "Tambah ke rencana" tetap memakai ringkasan (id sama dengan di Jelajahi)
  fireEvent.press(screen.getByTestId('btn-food-add'));
  expect(mockPlan.toggleFood).toHaveBeenCalledWith(summary);
});

test('detail Bandung Xplore gagal dimuat: layar tetap tampil dari ringkasan, tanpa kotak kosong', async () => {
  Api.getFoodDetail.mockRejectedValueOnce(new Error('offline'));
  renderScreen();
  await waitFor(() => expect(screen.getByTestId('food-about')).toHaveTextContent('Belum ada deskripsi untuk tempat ini.'));
  expect(screen.queryByTestId('stat-visit')).toBeNull();
  expect(screen.queryByTestId('stat-ticket')).toBeNull();
  expect(screen.getByText('Pasar Cihapit')).toBeTruthy();
});

test('utils/food: closed_days (0 = Senin), parkir tanpa tempat, hari tutup', () => {
  const { openDaysSentence, parkingText, hoursSummary } = require('../src/utils/food');
  expect(openDaysSentence({ closed_days: [6] })).toBe('Buka Senin sampai Sabtu. Tutup Minggu.');
  expect(openDaysSentence({ closed_days: [] })).toBe('Buka setiap hari.');
  expect(parkingText({ parking: { type: 'tidak_ada', capacity: 0, vehicle: null } })).toBe('Tidak ada area parkir khusus.');
  expect(parkingText({ parking: { type: 'luas', capacity: 120, vehicle: 'mobil' } })).toBe('Parkir luas untuk mobil, sekitar 120 kendaraan.');
  expect(hoursSummary({ ...braga }, new Date(2026, 11, 14)).value).toBe('Tutup hari ini'); // Senin
  expect(hoursSummary({ ...braga }, new Date(2026, 11, 11))).toEqual(expect.objectContaining({ value: 'Buka 17.00 sampai 23.59', label: 'Buka sampai larut malam' }));
});