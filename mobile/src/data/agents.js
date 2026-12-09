// Agen wisata mitra (pemandu & transportasi). Semua data agen diambil dari API (GET /agents, GET /admin/agents);
// file ini hanya berisi konstanta layanan dan pemeta bentuk data API → bentuk yang dipakai layar.
// Harga per grup, belum termasuk tiket masuk. priceGroup = harga pemandu per hari + harga transportasi.

export const AGENT_SERVICES = [
  { key: 'pemandu', label: 'Pemandu' },
  { key: 'transportasi', label: 'Transportasi' },
];

const AGENT_COLORS = ['#2F7D5B', '#2A5CA8', '#B26A1F', '#7A4FB5', '#B0413E', '#1F7A8C'];

// Warna logo inisial tetap untuk satu agen (dari id), jadi tidak berubah tiap kali daftar dimuat
function colorFor(id = '') {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) % 9973;
  return AGENT_COLORS[h % AGENT_COLORS.length];
}

// Inisial dari nama agen, mis. "Sora Trip Bandung" → "ST"
export function agentInitials(name = '') {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
}

// '6281223456789' → '0812-2345-6789'
export function formatWhatsapp(wa) {
  const d = String(wa || '').replace(/\D/g, '');
  if (!d) return '';
  const local = d.startsWith('62') ? `0${d.slice(2)}` : d;
  return local.replace(/^(\d{4})(\d{4})(\d+)$/, '$1-$2-$3');
}

// "Pemandu + mobil 6 orang" untuk kartu agen
function serviceLabel(a) {
  const parts = [];
  if (a.services.includes('pemandu')) parts.push('Pemandu');
  if (a.services.includes('transportasi')) parts.push([a.vehicleType ? a.vehicleType.toLowerCase() : 'transportasi', a.groupSize ? `${a.groupSize} orang` : null].filter(Boolean).join(' '));
  return parts.join(' + ') || '-';
}

// Bentuk API → bentuk layar.
// API: { id, name, services, vehicle, capacity, price_guide_per_day, price_transport, whatsapp? (hanya admin) }
export function toAgent(raw) {
  if (!raw) return null;
  const services = Array.isArray(raw.services) ? raw.services : [];
  const priceGuide = services.includes('pemandu') ? raw.price_guide_per_day || 0 : 0;
  const priceTransport = services.includes('transportasi') ? raw.price_transport || 0 : 0;
  const agent = {
    id: raw.id,
    name: raw.name || '',
    services,
    vehicleType: raw.vehicle || '',
    groupSize: raw.capacity || null,
    priceGuide,
    priceTransport,
    priceGroup: priceGuide + priceTransport,
    whatsapp: raw.whatsapp || null,
    initials: agentInitials(raw.name),
    color: colorFor(raw.id),
  };
  agent.vehicle = serviceLabel(agent);
  return agent;
}

// Isi form Tambah/Edit Agen → body POST/PATCH /admin/agents
export function toAgentBody(v) {
  const services = v.services;
  const withGuide = services.includes('pemandu');
  const withTransport = services.includes('transportasi');
  return {
    name: v.name.trim(),
    whatsapp: v.contact.trim(),
    services,
    vehicle: withTransport ? v.vehicleType.trim() : null,
    capacity: withTransport ? Number(v.groupSize) : null,
    price_guide_per_day: withGuide ? Number(v.priceGuide) : null,
    price_transport: withTransport ? Number(v.priceTransport) : null,
  };
}

// Harga per orang; tanpa kapasitas (hanya pemandu) = harga per grup
export function pricePerPerson(agent) {
  return Math.round(agent.priceGroup / (agent.groupSize || 1));
}
