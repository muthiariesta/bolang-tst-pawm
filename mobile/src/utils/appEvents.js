import { DeviceEventEmitter } from 'react-native';

// Sinyal antarlayar tanpa menunggu event fokus navigasi.
// Dipancarkan setiap kali isi itinerary di server berubah dari layar lain
// (mis. admin menyimpan tempat baru yang langsung masuk ke draft), supaya tab Rencana memuat ulang.
export const ITINERARIES_CHANGED = 'bolang.itinerariesChanged';

export function notifyItinerariesChanged() {
  DeviceEventEmitter.emit(ITINERARIES_CHANGED);
}

export function onItinerariesChanged(handler) {
  const sub = DeviceEventEmitter.addListener(ITINERARIES_CHANGED, handler);
  return () => sub.remove();
}
