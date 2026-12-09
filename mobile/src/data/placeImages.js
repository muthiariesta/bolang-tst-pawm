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
// Tempat di itinerary (place_snapshot) tidak membawa field photo, jadi fotonya juga diambil lewat
// endpoint itu berdasarkan id. Kalau tempatnya tidak punya foto (404), PlaceImage memakai foto kategori.
export function getPlaceImage(place) {
  const isSnapshot = place && !('photo' in place) && place.id && !String(place.id).startsWith('xplore:');
  if ((place?.photo?.url || isSnapshot) && API_URL && !USE_DUMMY) {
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

// Kuliner dari Xplor Bandung tidak membawa foto. Kartu kuliner memakai foto lokal menurut jenis masakan:
// jajanan, kafe, kopi, dan camilan → foto jajanan; selain itu → foto makanan berat (Figma 23).
const FOOD_LOCAL = {
  jajanan: require('../../assets/images/food/jajanan.jpg'),
  makananBerat: require('../../assets/images/food/makanan-berat.jpg'),
};

export function getFoodImageKey(food) {
  return /jajan|kafe|kopi|camil|minum|snack|dessert|es /i.test(String(food?.cuisine || '')) ? 'jajanan' : 'makananBerat';
}

export function getFoodImage(food) {
  const url = food?.photo?.url || food?.image_url;
  if (url) return { uri: url };
  return FOOD_LOCAL[getFoodImageKey(food)];
}

export function getFoodFallbackImage(food) {
  return FOOD_LOCAL[getFoodImageKey(food)];
}

export const ILLUSTRATION = require('../../assets/images/illustration.png');
