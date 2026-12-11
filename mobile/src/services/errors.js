export const FRIENDLY_MESSAGES = {
  EMAIL_TAKEN: 'Email sudah terdaftar. Silakan masuk.',
  PLACE_EXISTS: 'Tempat dengan ID ini sudah ada di Katalog Tempat.',
  NOT_FINISHED: 'Tandai itinerary selesai dulu sebelum dibagikan sebagai template.',
  UNAUTHORIZED: 'Silakan masuk terlebih dahulu.',
  TOKEN_EXPIRED: 'Sesi kamu berakhir. Silakan masuk lagi.',
  INVALID_CREDENTIALS: 'Email atau kata sandi salah.',
  INVALID_API_KEY: 'API key tidak valid.',
  FORBIDDEN: 'Kamu tidak punya akses untuk aksi ini.',
  NOT_FOUND: 'Data tidak ditemukan.',
  PLACE_NOT_FOUND: 'Tempat tidak ditemukan di Katalog Tempat.',
  AGENT_NOT_FOUND: 'Agen tidak ditemukan.',
  VALIDATION_ERROR: 'Data belum lengkap atau tidak valid.',
  INVALID_ORDER: 'Urutan stop tidak valid.',
  ALREADY_IN_ITINERARY: 'Tempat ini sudah ada di itinerary.',
  TOO_MANY_PLACES: 'Itinerary maksimal berisi 30 tempat.',
  DATE_OUT_OF_RANGE: 'Tanggal mulai tidak boleh di masa lalu.',
  RATE_LIMITED: 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.',
  UPSTREAM_UNAVAILABLE: 'Data cuaca sedang tidak tersedia.',
  NETWORK: 'Tidak bisa terhubung ke server. Periksa koneksi internet lalu coba lagi.',
  TIMEOUT: 'Server terlalu lama merespons. Coba lagi sebentar lagi.',
  NO_BASE_URL: 'EXPO_PUBLIC_API_URL belum diisi di file .env.',
  NO_ORCHESTRATOR: 'Layanan Orkestrasi Rencana belum tersedia.',
  NOT_AVAILABLE: 'Fitur ini belum tersedia di server. Coba lagi nanti.',
  NOT_AGENT: 'Akun ini belum terdaftar sebagai agen.',
  ALREADY_AGENT: 'Akunmu sudah terdaftar sebagai agen.',
  APPLICATION_PENDING: 'Pengajuanmu masih ditinjau admin.',
  BOOKING_EXISTS: 'Rencana ini sudah punya pesanan agen yang aktif. Batalkan dulu sebelum memesan agen lain.',
  INVALID_STATUS: 'Statusnya sudah berubah. Muat ulang untuk melihat yang terbaru.',
  OWN_AGENT: 'Kamu tidak bisa memesan jasa agenmu sendiri.',
  OVER_CAPACITY: 'Jumlah peserta melebihi kapasitas kendaraan agen ini.',
  EMPTY_ITINERARY: 'Rencana ini belum punya kunjungan terjadwal.',
  AGENT_HAS_ACTIVE_BOOKINGS: 'Agen ini masih punya pesanan menunggu atau diterima, jadi belum bisa dihapus.',
};

export class ApiError extends Error {
  constructor(message, { status = 0, code = null, details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function friendlyMessage(code, fallback) {
  return (code && FRIENDLY_MESSAGES[code]) || fallback || 'Terjadi kesalahan. Coba lagi.';
}

export function isAuthError(error) {
  return error?.status === 401;
}
