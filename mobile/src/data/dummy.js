import { buildOpeningHours } from '../utils/openingHours';
import { addDays, toISODate } from '../utils/format';

const everyday = (open, close) => buildOpeningHours({ open, close });
const closedOn = (open, close, closedDays) => buildOpeningHours({ open, close, closedDays });

export const DUMMY_PLACES = [
  {
    id: 'curug-malela', name: 'Curug Malela', category: 'curug', lat: -7.0219, lon: 107.2075,
    region_code: '32.17.10', region_name: 'Rongga, Kab. Bandung Barat', outdoor: true, default_visit_min: 120,
    opening_hours: everyday('06:00', '17:00'),
    description: "Air terjun bertingkat lima yang dijuluki 'Niagara mini'. Akses menantang dan jauh dari pusat kota, jadi sebaiknya dijadwalkan pagi saat cuaca cerah.",
  },
  {
    id: 'tebing-keraton', name: 'Tebing Keraton', category: 'tebing', lat: -6.8344, lon: 107.6635,
    region_code: '32.04.25', region_name: 'Cimenyan, Kab. Bandung', outdoor: true, default_visit_min: 60,
    opening_hours: everyday('05:30', '18:00'),
    description: 'Tebing di Taman Hutan Raya dengan pemandangan lautan kabut saat matahari terbit.',
  },
  {
    id: 'gua-pawon', name: 'Gua Pawon', category: 'situs_sejarah', lat: -6.8311, lon: 107.4326,
    region_code: '32.17.05', region_name: 'Cipatat, Kab. Bandung Barat', outdoor: true, default_visit_min: 60,
    opening_hours: everyday('08:00', '16:00'),
    description: 'Gua prasejarah tempat ditemukannya kerangka manusia purba Bandung.',
  },
  {
    id: 'kawah-putih', name: 'Kawah Putih', category: 'kawah', lat: -7.1661, lon: 107.4021,
    region_code: '32.04.31', region_name: 'Rancabali, Kab. Bandung', outdoor: true, default_visit_min: 90,
    opening_hours: everyday('07:00', '17:00'),
    description: 'Danau kawah berwarna putih kehijauan di ketinggian 2.400 mdpl.',
  },
  {
    id: 'situ-patenggang', name: 'Situ Patenggang', category: 'danau', lat: -7.1667, lon: 107.3578,
    region_code: '32.04.31', region_name: 'Rancabali, Kab. Bandung', outdoor: true, default_visit_min: 90,
    opening_hours: everyday('07:00', '17:00'),
    description: 'Danau di tengah kebun teh dengan legenda Batu Cinta.',
  },
  {
    id: 'tangkuban-parahu', name: 'Tangkuban Parahu', category: 'kawah', lat: -6.7597, lon: 107.6098,
    region_code: '32.17.11', region_name: 'Lembang, Kab. Bandung Barat', outdoor: true, default_visit_min: 90,
    opening_hours: everyday('07:00', '17:00'),
    description: 'Gunung berapi aktif dengan Kawah Ratu yang bisa dilihat dari tepi.',
  },
  {
    id: 'orchid-forest-cikole', name: 'Orchid Forest Cikole', category: 'kebun', lat: -6.7836, lon: 107.6436,
    region_code: '32.17.11', region_name: 'Lembang, Kab. Bandung Barat', outdoor: true, default_visit_min: 90,
    opening_hours: everyday('08:00', '18:00'),
    description: 'Hutan pinus dengan koleksi anggrek dan jembatan gantung.',
  },
  {
    id: 'curug-dago', name: 'Curug Dago', category: 'curug', lat: -6.8656, lon: 107.6156,
    region_code: '32.73.02', region_name: 'Coblong, Kota Bandung', outdoor: true, default_visit_min: 45,
    opening_hours: everyday('08:00', '17:00'),
    description: 'Curug di dalam kota dengan prasasti Raja Thailand.',
  },
  {
    id: 'museum-geologi', name: 'Museum Geologi', category: 'museum', lat: -6.9006, lon: 107.6215,
    region_code: '32.73.06', region_name: 'Bandung Wetan, Kota Bandung', outdoor: false, default_visit_min: 90,
    opening_hours: closedOn('09:00', '15:30', ['fri']),
    description: 'Koleksi batuan, fosil, dan replika T-Rex. Pilihan ruang tertutup saat hujan.',
  },
  {
    id: 'museum-kaa', name: 'Museum Konferensi Asia Afrika', category: 'museum', lat: -6.9211, lon: 107.6094,
    region_code: '32.73.07', region_name: 'Sumur Bandung, Kota Bandung', outdoor: false, default_visit_min: 60,
    opening_hours: closedOn('09:00', '15:00', ['mon']),
    description: 'Gedung Merdeka, tempat Konferensi Asia Afrika 1955.',
  },
  {
    id: 'gedung-sate', name: 'Gedung Sate', category: 'situs_sejarah', lat: -6.9025, lon: 107.6188,
    region_code: '32.73.06', region_name: 'Bandung Wetan, Kota Bandung', outdoor: false, default_visit_min: 45,
    opening_hours: closedOn('08:00', '16:00', ['sun']),
    description: 'Ikon Bandung bergaya Indo-Eropa dengan museum di lantai dasar.',
  },
  {
    id: 'observatorium-bosscha', name: 'Observatorium Bosscha', category: 'situs_sejarah', lat: -6.8247, lon: 107.6157,
    region_code: '32.17.11', region_name: 'Lembang, Kab. Bandung Barat', outdoor: false, default_visit_min: 90,
    opening_hours: closedOn('09:00', '15:00', ['sun', 'mon']),
    description: 'Observatorium tertua di Indonesia, kunjungan dengan pemandu.',
  },
  {
    id: 'trans-studio-bandung', name: 'Trans Studio Bandung', category: 'rekreasi', lat: -6.9255, lon: 107.6337,
    region_code: '32.73.17', region_name: 'Batununggal, Kota Bandung', outdoor: false, default_visit_min: 180,
    opening_hours: everyday('10:00', '21:00'),
    description: 'Taman hiburan dalam ruangan.',
  },
];

export const DUMMY_TEMPLATES = [
  {
    id: 'tpl-lembang', title: 'Akhir pekan alam Lembang', days: 2, featured: true, partner_label: 'Mitra · Iklan',
    place_ids: ['tangkuban-parahu', 'orchid-forest-cikole', 'tebing-keraton', 'observatorium-bosscha', 'curug-dago', 'museum-geologi'],
  },
  {
    id: 'tpl-curug', title: 'Jelajah curug tersembunyi', days: 1, featured: true, partner_label: 'Mitra · Iklan',
    place_ids: ['curug-malela', 'gua-pawon', 'curug-dago', 'museum-geologi'],
  },
  {
    id: 'tpl-dago', title: 'Santai sehari Dago', days: 1, featured: false, partner_label: null,
    place_ids: ['curug-dago', 'tebing-keraton', 'gedung-sate'],
  },
  {
    id: 'tpl-budaya', title: 'Budaya & sejarah Bandung', days: 2, featured: false, partner_label: null,
    place_ids: ['gedung-sate', 'museum-kaa', 'museum-geologi', 'gua-pawon', 'observatorium-bosscha', 'curug-dago', 'trans-studio-bandung'],
  },
  {
    id: 'tpl-ciwidey', title: 'Kawah & danau Ciwidey', days: 1, featured: false, partner_label: null,
    place_ids: ['kawah-putih', 'situ-patenggang'],
  },
];

// Data pelengkap dari layanan mitra (lewat Orkestrasi Rencana).
export const DUMMY_STORIES = [
  { id: 's1', region_code: '32.17', title: 'Legenda Sangkuriang & Tangkuban Parahu', summary: 'Kisah perahu terbalik yang menjadi gunung di utara Bandung.' },
  { id: 's2', region_code: '32.17', title: 'Legenda Curug Malela', summary: "Asal-usul 'Niagara mini' di Bandung Barat menurut warga Rongga." },
  { id: 's3', region_code: '32.73', title: 'Bandung Lautan Api', summary: 'Peristiwa 1946 ketika warga membakar kota sebelum mundur ke selatan.' },
  { id: 's4', region_code: '32.04', title: 'Batu Cinta Situ Patenggang', summary: 'Kisah Ki Santang dan Dewi Rengganis yang saling mencari.' },
];

const inDays = (n) => addDays(toISODate(), n);
export const DUMMY_EVENTS = [
  { id: 'e1', region_code: '32.73', place_id: 'gedung-sate', title: 'Gelar Budaya Sunda di Gedung Sate', date: inDays(0), time: '19:00', summary: 'Pentas degung, jaipongan, dan wayang golek di halaman Gedung Sate.' },
  { id: 'e2', region_code: '32.17', place_id: 'tangkuban-parahu', title: 'Festival Seni Lembang', date: inDays(2), time: '09:00', summary: 'Pertunjukan angklung dan karinding di alun-alun Lembang.' },
  { id: 'e3', region_code: '32.73', place_id: 'museum-kaa', title: 'Malam Museum KAA', date: inDays(4), time: '18:30', summary: 'Tur malam berpemandu dan pemutaran film dokumenter Konferensi Asia Afrika.' },
  { id: 'e4', region_code: '32.04', place_id: 'situ-patenggang', title: 'Ngaruat Situ', date: inDays(7), time: '08:00', summary: 'Upacara adat syukuran di tepi Situ Patenggang.' },
  { id: 'e5', region_code: '32.73', title: 'Pasar Seni Braga', date: inDays(9), time: '10:00', summary: 'Pameran seni rupa jalanan di Jalan Braga.' },
  { id: 'e6', region_code: '32.17', place_id: 'observatorium-bosscha', title: 'Malam Peneropongan Publik', date: inDays(12), time: '18:00', summary: 'Peneropongan bintang terbuka untuk umum, kuota terbatas.' },
];

export const DUMMY_FOOD = [
  { id: 'f1', name: 'Sate Kelinci Lembang', cuisine: 'Sate', distance_m: 800, open_now: true, lat: -6.812, lon: 107.618 },
  { id: 'f2', name: 'Kopi Armor Dago', cuisine: 'Kafe', distance_m: 3200, open_now: true, lat: -6.857, lon: 107.632 },
  { id: 'f3', name: 'Batagor Riri', cuisine: 'Jajanan', distance_m: 1500, open_now: false, lat: -6.917, lon: 107.613 },
  { id: 'f4', name: 'Mie Kocok Mang Dadeng', cuisine: 'Mi', distance_m: 2100, open_now: true, lat: -6.910, lon: 107.623 },
  { id: 25, name: 'Braga Culinary Night', cuisine: 'Sentra kuliner', distance_m: 600, open_now: true, halal: false, price_level: 2, lat: -6.916, lon: 107.6093 },
];

export const DUMMY_FOOD_DETAILS = {
  f4: {
    id: 'f4', name: 'Mie Kocok Mang Dadeng', category: 'kuliner', description: 'Mie kocok kaki sapi legendaris, tempat makan beratap.',
    address: 'Jl. Banceuy, Sumur Bandung', lat: -6.91, lon: 107.623, open_time: '09:00', close_time: '21:00', closed_days: [],
    parking: { type: 'sedang', capacity: 20, vehicle: 'motor' }, rain_friendly: true, halal: true, avg_visit_minutes: 45,
    ticket_price: 0, food_type: 'makanan_berat', price_level: 1, signature_menu: ['mie kocok'], is_open_now: true, is_peak_now: false,
    peak_hint: 'ramai pukul 12.00-13.00', photo: null,
  },
  25: {
    id: 25, slug: 'braga-culinary-night', name: 'Braga Culinary Night', category: 'kuliner',
    description: 'Pasar kuliner malam di Braga, menu campuran (tidak semua halal).', address: 'Jl. Braga, Sumur Bandung',
    lat: -6.916, lon: 107.6093, open_time: '17:00', close_time: '23:59', closed_days: [0, 1, 2, 3],
    peak_hours: { weekday: [['18:30', '21:00']], weekend: [['18:00', '23:00']] },
    parking: { type: 'terbatas', capacity: 60, vehicle: 'motor' },
    rain_friendly: false, halal: false, avg_visit_minutes: 90, ticket_price: 0, food_type: 'sentra_kuliner', price_level: 2,
    signature_menu: ['sate', 'kopi', 'aneka jajanan'], corridor_slug: 'asia-afrika-braga',
    is_open_now: true, is_peak_now: true, open_late: true, zone: 'kota', peak_hint: 'sedang jam ramai sampai 21.00',
    photo: null,
  },
};

export const DUMMY_USER = { id: 'u-demo', name: 'Sari Wulandari', email: 'demo@bolang.id', role: 'admin' };
export const DUMMY_PASSWORD = 'bolang2026';

export const DUMMY_EXTRA_USERS = [
  { id: 'u-wisata', name: 'Rizky Pratama', email: 'wisata@bolang.id', role: 'user', agent_id: null },
  { id: 'u-agen', name: 'Dewi Anggraini', email: 'agen@bolang.id', role: 'user', agent_id: 'agt_sora' },
];

export const DUMMY_AGENTS = [
  { id: 'agt_sora', user_id: 'u-agen', name: 'Sora Trip Bandung', services: ['pemandu', 'transportasi'], vehicle: 'Mobil', capacity: 6, price_guide_per_hour: 30000, price_transport_per_hour: 50000, min_hours: 4, whatsapp: '6280000000001' },
  { id: 'agt_parahyangan', user_id: null, name: 'Parahyangan Jelajah', services: ['pemandu', 'transportasi'], vehicle: 'Mobil', capacity: 7, price_guide_per_hour: 35000, price_transport_per_hour: 55000, min_hours: 4, whatsapp: '6280000000002' },
  { id: 'agt_ciwidey', user_id: null, name: 'Kawan Ciwidey Tour', services: ['pemandu', 'transportasi'], vehicle: 'Elf', capacity: 12, price_guide_per_hour: 40000, price_transport_per_hour: 80000, min_hours: 5, whatsapp: '6280000000003' },
  { id: 'agt_lembang', user_id: null, name: 'Lembang Bersama', services: ['pemandu'], vehicle: null, capacity: null, price_guide_per_hour: 25000, price_transport_per_hour: null, min_hours: 3, whatsapp: '6280000000004' },
];

export const DUMMY_APPLICATIONS = [
  {
    id: 'ap_1',
    user_id: 'u-calon',
    status: 'ditinjau',
    data: { name: 'Bandung Lestari Trip', whatsapp: '6281223456789', services: ['pemandu', 'transportasi'], vehicle: 'Mobil', capacity: 6, price_guide_per_hour: 30000, price_transport_per_hour: 50000, min_hours: 4 },
    created_at: '2026-12-11T09:00:00+07:00',
    reject_reason: null,
    agent_id: null,
    reviewed_at: null,
    email: 'nadia.p@email.com',
    user_name: 'Nadia Putri',
  },
];