export const AGENT_SERVICES = [
  { key: 'pemandu', label: 'Pemandu', icon: 'person-outline' },
  { key: 'transportasi', label: 'Transportasi', icon: 'car-outline' },
];

const AGENT_COLORS = ['#2F7D5B', '#2A5CA8', '#B26A1F', '#7A4FB5', '#B0413E', '#1F7A8C'];

const LEGACY_HOURS_PER_DAY = 8;
export const DEFAULT_MIN_HOURS = 4;

function colorFor(id = '') {
  let h = 0;
  const s = String(id);
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) % 9973;
  return AGENT_COLORS[h % AGENT_COLORS.length];
}

export function agentInitials(name = '') {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
}

export function formatWhatsapp(wa) {
  const d = String(wa || '').replace(/\D/g, '');
  if (!d) return '';
  const local = d.startsWith('62') ? `0${d.slice(2)}` : d;
  return local.replace(/^(\d{4})(\d{4})(\d+)$/, '$1-$2-$3');
}

export function serviceLabel(a) {
  const parts = [];
  if (a.services.includes('pemandu')) parts.push('Pemandu');
  if (a.services.includes('transportasi')) {
    const vehicle = a.vehicleType ? a.vehicleType.toLowerCase() : 'transportasi';
    parts.push([vehicle, a.groupSize ? `${a.groupSize} kursi` : null].filter(Boolean).join(' '));
  }
  return parts.join(' + ') || '-';
}

const hourly = (perHour, perDay) => {
  if (perHour != null && perHour !== '') return Number(perHour) || 0;
  if (perDay != null && perDay !== '') return Math.round((Number(perDay) || 0) / LEGACY_HOURS_PER_DAY);
  return 0;
};

export function toAgent(raw) {
  if (!raw) return null;
  const services = Array.isArray(raw.services) ? raw.services : [];
  const priceGuideHour = services.includes('pemandu') ? hourly(raw.price_guide_per_hour, raw.price_guide_per_day) : 0;
  const priceTransportHour = services.includes('transportasi') ? hourly(raw.price_transport_per_hour, raw.price_transport) : 0;
  const agent = {
    id: raw.id,
    name: raw.name || '',
    services,
    vehicleType: raw.vehicle || '',
    groupSize: raw.capacity || null,
    priceGuideHour,
    priceTransportHour,
    ratePerHour: priceGuideHour + priceTransportHour,
    minHours: Number(raw.min_hours ?? raw.min_hours_per_day) || DEFAULT_MIN_HOURS,
    whatsapp: raw.whatsapp || null,
    initials: agentInitials(raw.name),
    color: colorFor(raw.id),
  };
  agent.vehicle = serviceLabel(agent);
  return agent;
}

export function toApplicationBody(v) {
  const services = v.services;
  const withGuide = services.includes('pemandu');
  const withTransport = services.includes('transportasi');
  return {
    name: v.name.trim(),
    whatsapp: v.contact.trim(),
    services,
    vehicle: withTransport ? v.vehicleType.trim() : null,
    capacity: withTransport ? Number(v.groupSize) : null,
    price_guide_per_hour: withGuide ? Number(v.priceGuide) : null,
    price_transport_per_hour: withTransport ? Number(v.priceTransport) : null,
    min_hours: Number(v.minHours),
  };
}

const APPLICATION_STATUS_IN = { ditinjau: 'menunggu', menunggu: 'menunggu', disetujui: 'disetujui', ditolak: 'ditolak' };
export const APPLICATION_STATUS_OUT = { menunggu: 'ditinjau', disetujui: 'disetujui', ditolak: 'ditolak' };

export function toApplication(raw) {
  if (!raw) return null;
  const data = raw.data || raw;
  const agent = toAgent({ ...data, id: raw.id, name: data.name || data.business_name });
  const applicant = raw.applicant || (raw.user_id != null || raw.email ? { id: raw.user_id ?? null, name: raw.user_name || null, email: raw.email || null } : null);
  return {
    ...agent,
    status: APPLICATION_STATUS_IN[raw.status] || 'menunggu',
    reason: raw.reject_reason ?? raw.reason ?? null,
    agentId: raw.agent_id || null,
    applicant,
    createdAt: raw.created_at || null,
  };
}

export function agentFormValues(a) {
  return {
    name: a?.name || '',
    contact: formatWhatsapp(a?.whatsapp),
    services: a?.services?.length ? a.services : ['pemandu', 'transportasi'],
    vehicleType: a?.vehicleType || '',
    groupSize: a?.groupSize ? String(a.groupSize) : '',
    priceGuide: a?.priceGuideHour ? String(a.priceGuideHour) : '',
    priceTransport: a?.priceTransportHour ? String(a.priceTransportHour) : '',
    minHours: a?.minHours ? String(a.minHours) : String(DEFAULT_MIN_HOURS),
  };
}
