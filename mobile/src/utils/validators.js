import { RULES } from '../data/constants';
import { diffDays } from './format';
import { isValidTime, toMinutes } from './openingHours';
import { isInBandungRaya } from './geo';

const EMAIL_RE = /^\S+@\S+\.\S+$/;

export function validateAkun(values, mode = 'login') {
  const errors = {};
  if (mode === 'daftar' && !String(values.nama || '').trim()) {
    errors.nama = 'Nama wajib diisi';
  }
  if (!EMAIL_RE.test(String(values.email || '').trim())) {
    errors.email = 'Format email tidak valid';
  }
  if (String(values.password || '').length < 8) {
    errors.password = 'Kata sandi minimal 8 karakter';
  }
  return errors;
}

export function validateItinerary({ placeIds = [], startPoint, startDate, days, today, maxHours, fill }) {
  const errors = {};
  if (!placeIds.length) errors.places = 'Pilih minimal 1 tempat dari Katalog Tempat';
  if (!startPoint || startPoint.lat == null || startPoint.lon == null) errors.startPoint = 'Pilih titik awal';
  if (!startDate) {
    errors.startDate = 'Pilih tanggal mulai';
  } else if (today) {
    const offset = diffDays(today, startDate);
    if (offset < 0) errors.startDate = 'Tanggal mulai tidak boleh di masa lalu';
    else if (offset > RULES.maxStartDays) errors.startDate = 'Tanggal mulai paling lambat 1 tahun ke depan';
  }
  const d = Number(days);
  if (!Number.isInteger(d) || d < 1 || d > RULES.maxDays) {
    errors.days = `Jumlah hari 1 sampai ${RULES.maxDays}`;
  }
  if (maxHours != null) {
    const h = Number(maxHours);
    if (!Number.isFinite(h) || h < RULES.minMaxHours || h > RULES.maxMaxHours) {
      errors.maxHours = `Batas jam per hari ${RULES.minMaxHours} sampai ${RULES.maxMaxHours} jam`;
    } else if (fill?.status === 'kurang') {
      errors.maxHours = `Tempat yang dipilih baru mengisi sekitar ${Math.round((fill.perDayMin || 0) / 6) / 10} jam per hari. Tambah tempat atau kurangi batas jam.`;
    }
  }
  return errors;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REGION_RE = /^\d{2}\.\d{2}(\.\d{2})?$/; // kode Kemendagri: 32.73 atau 32.73.01
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validatePlace(values) {
  const errors = {};
  if (!String(values.name || '').trim()) errors.name = 'Nama tempat wajib diisi';
  if (!SLUG_RE.test(String(values.id || ''))) errors.id = 'ID huruf kecil & tanda hubung, mis. curug-cimahi';

  const lat = Number(values.lat);
  const lon = Number(values.lon);
  if (values.lat === '' || Number.isNaN(lat)) errors.lat = 'Latitude wajib angka';
  if (values.lon === '' || Number.isNaN(lon)) errors.lon = 'Longitude wajib angka';
  if (!errors.lat && !errors.lon && !isInBandungRaya(lat, lon)) {
    errors.lat = 'Koordinat di luar Bandung Raya';
  }

  if (!REGION_RE.test(String(values.region_code || '').trim())) {
    errors.region_code = 'Format kode kecamatan, mis. 32.17.01';
  }
  if (!values.category) errors.category = 'Pilih kategori';

  if (!isValidTime(values.open)) errors.open = 'Format HH:MM';
  if (!isValidTime(values.close)) errors.close = 'Format HH:MM';
  if (!errors.open && !errors.close && toMinutes(values.open) >= toMinutes(values.close)) {
    errors.close = 'Jam tutup harus setelah jam buka';
  }
  if ((values.closedDays || []).length >= 7) errors.open = 'Minimal satu hari buka';

  const visit = Number(values.default_visit_min);
  if (!Number.isInteger(visit) || visit < 15 || visit > 480) {
    errors.default_visit_min = 'Lama kunjungan 15–480 menit';
  }
  if (values.verified_at && !DATE_RE.test(values.verified_at)) {
    errors.verified_at = 'Format YYYY-MM-DD';
  }
  if (typeof values.outdoor !== 'boolean') errors.outdoor = 'Tentukan ruang terbuka atau tertutup';
  return errors;
}

export function validateAgentApplication(values) {
  const errors = {};
  const services = values.services || [];
  if (String(values.name || '').trim().length < 3) errors.name = 'Nama usaha minimal 3 huruf';
  const phone = String(values.contact || '').replace(/[^\d+]/g, '');
  if (!phone) errors.contact = 'Isi nomor WhatsApp usaha';
  else if (!/^(\+62|62|0)8\d{7,12}$/.test(phone)) errors.contact = 'Nomor WhatsApp tidak valid, mis. 0812-2345-6789';
  if (!services.length) errors.services = 'Pilih minimal satu layanan';
  const hasTransport = services.includes('transportasi');
  if (hasTransport && String(values.vehicleType || '').trim().length < 2) errors.vehicleType = 'Isi jenis kendaraan';
  const cap = Number(values.groupSize);
  if (hasTransport && (!Number.isInteger(cap) || cap < 1 || cap > 60)) errors.groupSize = 'Kapasitas 1–60 orang';
  if (services.includes('pemandu') && !(Number(values.priceGuide) > 0)) errors.priceGuide = 'Isi tarif pemandu';
  if (hasTransport && !(Number(values.priceTransport) > 0)) errors.priceTransport = 'Isi tarif transportasi';
  const min = Number(values.minHours);
  if (!Number.isInteger(min) || min < 1 || min > 12) errors.minHours = 'Minimal jam 1–12 jam';
  return errors;
}

export function validateOrder(values) {
  const errors = {};
  if (!values.itineraryId) errors.itineraryId = 'Pilih rencana perjalanan';
  const people = Number(values.people);
  if (!Number.isInteger(people) || people < 1 || people > 60) errors.people = 'Peserta 1–60 orang';
  if (!/^([01]\d|2[0-3])[:.][0-5]\d$/.test(String(values.pickupTime || '').trim())) errors.pickupTime = 'Format jam 07.30';
  if (String(values.pickupPoint || '').trim().length < 3) errors.pickupPoint = 'Isi titik jemput';
  const phone = String(values.whatsapp || '').replace(/[^\d+]/g, '');
  if (!phone) errors.whatsapp = 'Isi nomor WhatsApp kamu';
  else if (!/^(\+62|62|0)8\d{7,12}$/.test(phone)) errors.whatsapp = 'Nomor WhatsApp tidak valid, mis. 0812-3456-7890';
  if (String(values.note || '').length > 300) errors.note = 'Catatan maksimal 300 karakter';
  return errors;
}

export function validatePayment(values) {
  const errors = {};
  const price = Number(values.agreedPrice);
  if (!(price > 0)) errors.agreedPrice = 'Isi harga disepakati';
  const received = Number(values.received || 0);
  if (received < 0) errors.received = 'Jumlah tidak valid';
  else if (price > 0 && received > price) errors.received = 'Melebihi harga disepakati';
  if (values.status === 'lunas' && price > 0 && received !== price) errors.received = 'Status Lunas berarti jumlah diterima sama dengan harga';
  if (values.status === 'dp' && !(received > 0)) errors.received = 'Isi jumlah DP yang diterima';
  else if (values.status === 'dp' && price > 0 && received >= price) errors.received = 'DP harus kurang dari harga disepakati. Pilih Lunas bila sudah dibayar penuh';
  return errors;
}

export function hasErrors(errors) {
  return Object.keys(errors).length > 0;
}

export function slugify(text = '') {
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
