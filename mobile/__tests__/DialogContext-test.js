// Pop-up bergaya Bolang pengganti Alert.alert bawaan HP.
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DialogProvider, useDialog } from '../src/context/DialogContext';

let dialog;
function Grab() {
  dialog = useDialog();
  return null;
}
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const renderDialog = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DialogProvider>
        <Grab />
      </DialogProvider>
    </SafeAreaProvider>,
  );

test('tanpa aksi: judul, pesan, dan satu tombol "Oke" yang menutup pop-up', () => {
  renderDialog();
  act(() => dialog.alert('Berhasil', 'Rencana disimpan.'));
  expect(screen.getByText('Berhasil')).toBeTruthy();
  expect(screen.getByText('Rencana disimpan.')).toBeTruthy();
  fireEvent.press(screen.getByText('Oke'));
  expect(screen.queryByText('Rencana disimpan.')).toBeNull();
});

test('konfirmasi: "Batal" di bawah, aksi utama menjalankan onPress', () => {
  const onLogout = jest.fn();
  const onCancel = jest.fn();
  renderDialog();
  act(() =>
    dialog.alert('Keluar dari akun?', 'Itinerary tetap tersimpan.', [
      { text: 'Batal', style: 'cancel', onPress: onCancel },
      { text: 'Keluar', style: 'destructive', onPress: onLogout },
    ], { tone: 'danger' }),
  );
  expect(screen.getByTestId('dialog-secondary')).toBeTruthy();
  fireEvent.press(screen.getByText('Keluar'));
  expect(onLogout).toHaveBeenCalled();
  expect(onCancel).not.toHaveBeenCalled();
  expect(screen.queryByText('Keluar dari akun?')).toBeNull();
});

test('tombol X = aksi batal; aksi "secondary" hanya lewat tombolnya sendiri', () => {
  const onCancel = jest.fn();
  renderDialog();
  act(() => dialog.alert('Masuk dulu', 'Pesan', [{ text: 'Nanti', style: 'cancel', onPress: onCancel }, { text: 'Masuk' }]));
  fireEvent.press(screen.getByTestId('modal-close'));
  expect(onCancel).toHaveBeenCalled();

  const onAgain = jest.fn();
  act(() => dialog.alert('Tersimpan', 'Pesan', [{ text: 'Tambah lagi', style: 'secondary', onPress: onAgain }, { text: 'Selesai' }]));
  fireEvent.press(screen.getByTestId('modal-close'));
  expect(onAgain).not.toHaveBeenCalled(); // X hanya menutup
  act(() => dialog.alert('Tersimpan', 'Pesan', [{ text: 'Tambah lagi', style: 'secondary', onPress: onAgain }, { text: 'Selesai' }]));
  fireEvent.press(screen.getByText('Tambah lagi'));
  expect(onAgain).toHaveBeenCalled();
});
