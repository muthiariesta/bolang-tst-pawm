import { useState } from 'react';
import AppModal from './AppModal';
import { useLocation } from '../context/LocationContext';

// Pop-up izin lokasi (gaya Figma 25), muncul sekali setelah splash screen.
// Dialog sistem Android/iOS baru muncul setelah pengguna menekan "Izinkan akses lokasi".
export default function LocationPermissionModal() {
  const { shouldAsk, request, dismiss } = useLocation();
  const [busy, setBusy] = useState(false);

  const allow = async () => {
    setBusy(true);
    await request();
    setBusy(false);
  };

  return (
    <AppModal
      visible={shouldAsk}
      onClose={dismiss}
      closeLabel="Nanti saja"
      tone="lokasi"
      label="Izin lokasi"
      labelIcon="location-outline"
      title="Hitung jarak dari posisimu"
      highlight={{ strong: 'Real-time', text: 'Jarak ikut berubah saat kamu bergerak' }}
      points={[
        { icon: 'navigate-outline', text: 'Jarak ke tempat dan kuliner diukur dari posisimu sekarang, bukan dari Alun-Alun.' },
        { icon: 'phone-portrait-outline', text: 'Lokasi hanya dipakai di HP ini untuk menghitung jarak dan tidak dikirim ke server.' },
        { icon: 'settings-outline', text: 'Izin bisa diubah kapan saja di pengaturan HP.' },
      ]}
      primary={{ title: 'Izinkan akses lokasi', onPress: allow, loading: busy, testID: 'btn-allow-location' }}
      secondary={{ title: 'Nanti saja', onPress: dismiss, testID: 'btn-later-location' }}
      testID="location-modal"
    />
  );
}
