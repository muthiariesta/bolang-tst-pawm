import { getCategory } from './categories';

// Foto tempat datang dari API di `place.photo.url` (Wikimedia Commons, lengkap dengan kredit).
// Kalau tempat belum punya foto, aplikasi memakai foto lokal per kategori (diekspor dari desain Figma).
const LOCAL = {
  curug: require('../../assets/images/places/curug.jpg'),
  tebing: require('../../assets/images/places/tebing.jpg'),
  gua: require('../../assets/images/places/gua.jpg'),
  kawah: require('../../assets/images/places/kawah.jpg'),
};

const IMAGE_USER_AGENT = 'BolangApp/1.0 (https://bertigasamatitut.stei.fun/api/docs)';

export function getPlaceImage(place) {
  const url = place?.photo?.url || place?.image_url;
  // Wikimedia menolak unduhan foto tanpa User-Agent yang jelas, jadi aplikasi mengirim identitasnya.
  if (url) return { uri: url, headers: { 'User-Agent': IMAGE_USER_AGENT } };
  const cat = getCategory(place?.category);
  return LOCAL[cat.image] || LOCAL.tebing;
}

export const ILLUSTRATION = require('../../assets/images/illustration.png');
