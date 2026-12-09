import { useState } from 'react';
import AppModal from './AppModal';
import { useLocation } from '../context/LocationContext';

// Pop-up izin lokasi (gaya Figma 25).
// - Muncul sekali setelah splash screen (bila izin belum pernah ditanyakan).
// - Muncul lagi dari bagian yang memang butuh lokasi lewat location.ask(reason):
//   peta "Posisi saya", ubin jarak "Dari Alun-Alun", carousel "Dekat Alun-Alun Bandung".
// Dialog sistem Android/iOS baru muncul setelah pengguna menekan "Izinkan akses lokasi".
// Izin ditolak permanen → tombol "Buka Pengaturan" (dialog sistem tidak bisa muncul lagi). GPS mati → "Coba lagi".
const TITLES = {
  awal: 'Hitung jarak dari posisimu',
  peta: 'Tampilkan posisimu di peta',
  jarak: 'Ukur jarak dari posisimu',
  terdekat: 'Cari tempat terdekat darimu',
};

export default function LocationPermissionModal() {
  const { shouldAsk, prompt, status, canAskAgain, request, dismiss, openSettings, finishPrompt } = useLocation();
  const [busy, setBusy] = useState(false);
  const blocked = status === 'denied' && !canAskAgain; // ditolak permanen
  const gpsOff = status === 'unavailable';

  const allow = async () => {
    setBusy(true);
    const result = await request();
    setBusy(false);
    if (prompt && result !== 'unavailable') finishPrompt(result);
  };

  const later = () => {
    if (prompt) finishPrompt(status);
    else dismiss();
  };

  const settingsPoint = blocked
    ? { icon: 'settings-outline', text: 'Izin lokasi sedang ditolak. Buka Pengaturan, lalu izinkan Lokasi untuk aplikasi ini' }
    : gpsOff
      ? { icon: 'settings-outline', text: 'GPS di HP sedang mati. Nyalakan dulu, lalu tekan Coba lagi' }
      : { icon: 'settings-outline', text: 'Izin bisa diubah kapan saja di pengaturan HP' };

  return (
    <AppModal
      visible={Boolean(prompt) || shouldAsk}
      onClose={later}
      closeLabel="Nanti saja"
      tone="lokasi"
      title={gpsOff ? 'Nyalakan GPS dulu' : TITLES[prompt?.reason] || TITLES.awal}
      highlight={{ strong: 'Real-time' }}
      points={[
        { icon: 'navigate-outline', text: 'Jarak ke tempat dan kuliner diukur dari posisimu sekarang' },
        { icon: 'phone-portrait-outline', text: 'Lokasi hanya dipakai di HP ini untuk menghitung jarak' },
        settingsPoint,
      ]}
      primary={
        blocked
          ? { title: 'Buka Pengaturan', onPress: openSettings, testID: 'btn-open-settings' }
          : { title: gpsOff ? 'Coba lagi' : 'Izinkan akses lokasi', onPress: allow, loading: busy, testID: 'btn-allow-location' }
      }
      secondary={{ title: 'Nanti saja', onPress: later, testID: 'btn-later-location' }}
      testID="location-modal"
    />
  );
}
