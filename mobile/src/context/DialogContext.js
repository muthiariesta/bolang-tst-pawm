import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import AppModal from '../components/AppModal';
import AppText from '../components/AppText';

// Pengganti Alert.alert bawaan HP: pop-up bergaya Bolang (AppModal), seragam dengan pop-up lain.
// Bentuk panggilannya sama dengan Alert.alert supaya mudah dipakai:
//   const dialog = useDialog();
//   dialog.alert('Keluar dari akun?', 'Itinerary tetap tersimpan.', [
//     { text: 'Batal', style: 'cancel' },
//     { text: 'Keluar', style: 'destructive', onPress: logout },
//   ], { tone: 'danger', icon: 'log-out-outline', label: 'Akun' });
// Aksi bergaya 'cancel' (atau 'secondary') menjadi tombol teks di bawah; aksi lain menjadi tombol utama
// ('destructive' = tombol merah). Tanpa aksi → satu tombol "Oke".
// Tombol X / area gelap / tombol kembali = aksi 'cancel' bila ada, selain itu hanya menutup.
// Nada (tone): 'primary' (hijau, berhasil/info), 'danger' (merah, gagal/konfirmasi hapus),
// 'lokasi' (biru), atau nada lain dari AppModal.
const DialogContext = createContext(null);

export function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);

  const close = useCallback(() => setDialog(null), []);

  const alert = useCallback((title, message, actions, options = {}) => {
    setDialog({ title, message, actions: actions?.length ? actions : [{ text: 'Oke' }], ...options });
  }, []);

  const value = useMemo(() => ({ alert, close }), [alert, close]);

  const run = (action) => {
    close();
    action?.onPress?.();
  };

  const actions = dialog?.actions || [];
  const cancel = actions.find((a) => a.style === 'cancel');
  // tombol teks di bawah: aksi batal, atau aksi bergaya 'secondary' (mis. "Tambah lagi")
  const lower = cancel || actions.find((a) => a.style === 'secondary');
  const main = actions.filter((a) => a !== lower && a.style !== 'cancel');
  const primaryAction = main[main.length - 1];
  const extra = main.slice(0, -1); // aksi tambahan (jarang): tautan teks di atas tombol utama
  // hanya ada aksi batal → jadikan tombol utama supaya tetap ada tombol yang jelas
  const onlyCancel = !main.length && cancel;

  return (
    <DialogContext.Provider value={value}>
      {children}
      <AppModal
        visible={Boolean(dialog)}
        onClose={() => run(cancel)}
        closeLabel={cancel?.text || 'Tutup'}
        tone={dialog?.tone || 'primary'}
        label={dialog?.label}
        labelIcon={dialog?.icon}
        title={dialog?.title}
        primary={
          onlyCancel
            ? { title: cancel.text, onPress: () => run(cancel), testID: 'dialog-primary' }
            : primaryAction
              ? {
                  title: primaryAction.text,
                  variant: primaryAction.style === 'destructive' ? 'danger' : 'primary',
                  onPress: () => run(primaryAction),
                  testID: 'dialog-primary',
                }
              : undefined
        }
        secondary={!onlyCancel && lower ? { title: lower.text, onPress: () => run(lower), testID: 'dialog-secondary' } : undefined}
        testID="app-dialog"
      >
        {dialog?.message ? (
          <AppText variant="body" color="textSecondary" align="center">
            {dialog.message}
          </AppText>
        ) : null}
        {extra.map((a) => (
          <AppText key={a.text} variant="label" color="primaryDark" align="center" onPress={() => run(a)} accessibilityRole="button">
            {a.text}
          </AppText>
        ))}
      </AppModal>
    </DialogContext.Provider>
  );
}

export function useDialog() {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error('useDialog harus dipakai di dalam DialogProvider');
  return ctx;
}
