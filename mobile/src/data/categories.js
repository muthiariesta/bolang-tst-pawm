// Kategori Katalog Tempat. `key` = nilai field `category` di database backend (seed places.json).
// `tone` mengikuti variabel alias category/* di Figma:
// air & danau → biru, sejarah & budaya → ungu, kawah & hiburan → amber, alam terbuka → hijau.
// Urutan di sini = urutan chip dan pilihan di pop-up Filter.
export const CATEGORIES = [
  { key: 'danau', label: 'Danau', tone: 'blue', icon: 'boat-outline', image: 'kawah' },
  { key: 'kawah', label: 'Kawah', tone: 'amber', icon: 'flame-outline', image: 'kawah' },
  { key: 'air-terjun', label: 'Air terjun', tone: 'blue', icon: 'water-outline', image: 'curug' },
  { key: 'gunung', label: 'Gunung', tone: 'green', icon: 'triangle-outline', image: 'tebing' },
  { key: 'panorama', label: 'Panorama', tone: 'green', icon: 'image-outline', image: 'tebing' },
  { key: 'hutan', label: 'Hutan', tone: 'green', icon: 'leaf-outline', image: 'tebing' },
  { key: 'gua', label: 'Gua', tone: 'purple', icon: 'moon-outline', image: 'gua' },
  { key: 'pemandian-air-panas', label: 'Pemandian air panas', tone: 'blue', icon: 'thermometer-outline', image: 'curug' },
  { key: 'taman', label: 'Taman', tone: 'green', icon: 'flower-outline', image: 'tebing' },
  { key: 'taman-rekreasi', label: 'Taman rekreasi', tone: 'amber', icon: 'happy-outline', image: 'tebing' },
  { key: 'kebun-binatang', label: 'Kebun binatang', tone: 'green', icon: 'paw-outline', image: 'tebing' },
  { key: 'tempat-hiburan', label: 'Tempat hiburan', tone: 'amber', icon: 'game-controller-outline', image: 'tebing' },
  { key: 'kawasan-wisata', label: 'Kawasan wisata', tone: 'green', icon: 'map-outline', image: 'tebing' },
  { key: 'museum', label: 'Museum', tone: 'purple', icon: 'business-outline', image: 'gua' },
  { key: 'sejarah', label: 'Sejarah', tone: 'purple', icon: 'library-outline', image: 'gua' },
  { key: 'budaya', label: 'Budaya', tone: 'purple', icon: 'musical-notes-outline', image: 'gua' },
  { key: 'galeri', label: 'Galeri', tone: 'purple', icon: 'color-palette-outline', image: 'gua' },
  { key: 'wisata-edukasi', label: 'Wisata edukasi', tone: 'purple', icon: 'school-outline', image: 'gua' },
  { key: 'religi', label: 'Religi', tone: 'purple', icon: 'star-outline', image: 'gua' },
  { key: 'belanja', label: 'Belanja', tone: 'amber', icon: 'bag-handle-outline', image: 'tebing' },
  // Kategori lama (dipakai data dummy); tetap dikenali bila masih muncul.
  { key: 'curug', label: 'Curug', tone: 'blue', icon: 'water-outline', image: 'curug' },
  { key: 'tebing', label: 'Tebing & bukit', tone: 'green', icon: 'trail-sign-outline', image: 'tebing' },
  { key: 'kebun', label: 'Kebun & hutan', tone: 'green', icon: 'leaf-outline', image: 'tebing' },
  { key: 'situs_sejarah', label: 'Situs sejarah', tone: 'purple', icon: 'library-outline', image: 'gua' },
  { key: 'rekreasi', label: 'Rekreasi', tone: 'amber', icon: 'happy-outline', image: 'tebing' },
];

const BY_KEY = Object.fromEntries(CATEGORIES.map((c) => [c.key, c]));

// Label cadangan untuk kategori yang belum terdaftar di aplikasi (mis. ditambah admin).
function humanize(key = '') {
  const text = String(key).replace(/[-_]+/g, ' ').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Lainnya';
}

export function getCategory(key) {
  return BY_KEY[key] || { key, label: humanize(key), tone: 'neutral', icon: 'location-outline', image: 'tebing' };
}

export function getCategoryLabel(key) {
  return getCategory(key).label;
}

// Chip "Ruang terbuka" memakai field `outdoor`, bukan kategori.
export const OUTDOOR_FILTER = { key: '__outdoor', label: 'Ruang terbuka' };
export const ALL_FILTER = { key: '__all', label: 'Semua' };
// Chip "Kuliner" di Jelajahi: hanya kuliner dari Xplor Bandung (Figma 23).
export const KULINER_FILTER = { key: '__kuliner', label: 'Kuliner', tone: 'green', icon: 'restaurant-outline' };
