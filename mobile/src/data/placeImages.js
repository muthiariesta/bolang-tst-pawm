import { getCategory } from './categories';

// Foto tempat datang dari API di `place.photo.url` (Wikimedia Commons, lengkap dengan kredit).
// Kalau tempat belum punya foto, aplikasi memakai foto lokal per kategori (diekspor dari desain Figma).
const LOCAL = {
  curug: require('../../assets/images/places/curug.jpg'),
  tebing: require('../../assets/images/places/tebing.jpg'),
  gua: require('../../assets/images/places/gua.jpg'),
  kawah: require('../../assets/images/places/kawah.jpg'),
};

const API_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '');
const USE_DUMMY = process.env.EXPO_PUBLIC_USE_DUMMY === 'true';

// Wikimedia menolak unduhan langsung dari aplikasi (HTTP 403), jadi foto diambil lewat server Bolang:
// GET /places/{id}/photo mengunduh foto sekali dari photo.url, menyimpannya, lalu menyajikannya.
export function getPlaceImage(place) {
  if (place?.photo?.url && API_URL && !USE_DUMMY) {
    return { uri: `${API_URL}/places/${encodeURIComponent(place.id)}/photo` };
  }
  const url = place?.photo?.url || place?.image_url;
  if (url) return { uri: url };
  return getFallbackImage(place);
}

export function getFallbackImage(place) {
  const cat = getCategory(place?.category);
  return LOCAL[cat.image] || LOCAL.tebing;
}

export const ILLUSTRATION = require('../../assets/images/illustration.png');
