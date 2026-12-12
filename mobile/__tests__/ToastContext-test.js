// ToastContext: notifikasi singkat bergaya Bolang (tampil, detail, hilang sendiri, ketuk untuk menutup) dan planToast.
import { AccessibilityInfo, Pressable, Text } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider, useToast, planToast } from '../src/context/ToastContext';

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
function Trigger({ toast }) {
  const t = useToast();
  return (
    <Pressable testID="trigger" onPress={() => t.show(toast)}>
      <Text>tampilkan</Text>
    </Pressable>
  );
}
const renderToast = (toast) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ToastProvider>
        <Trigger toast={toast} />
      </ToastProvider>
    </SafeAreaProvider>,
  );

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('menampilkan pesan & detail, diumumkan ke pembaca layar, lalu hilang sendiri', () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  renderToast({ tone: 'success', message: 'Curug Dago ditambahkan ke rencana', detail: '3 tempat dipilih' });
  expect(screen.queryByTestId('toast')).toBeNull();
  fireEvent.press(screen.getByTestId('trigger'));
  expect(screen.getByText('Curug Dago ditambahkan ke rencana')).toBeTruthy();
  expect(screen.getByText('3 tempat dipilih')).toBeTruthy();
  expect(announce).toHaveBeenCalledWith('Curug Dago ditambahkan ke rencana. 3 tempat dipilih');
  act(() => jest.advanceTimersByTime(3500));
  expect(screen.queryByTestId('toast')).toBeNull();
  announce.mockRestore();
});

test('diketuk untuk menutup; durasi bisa diatur; tone tak dikenal tetap tampil', () => {
  renderToast({ tone: 'aneh', message: 'Tersimpan', duration: 10000 });
  fireEvent.press(screen.getByTestId('trigger'));
  act(() => jest.advanceTimersByTime(5000));
  expect(screen.getByText('Tersimpan')).toBeTruthy(); // belum lewat 10 detik
  fireEvent.press(screen.getByTestId('toast'));
  act(() => jest.advanceTimersByTime(500));
  expect(screen.queryByTestId('toast')).toBeNull();
});

test('toast baru menggantikan yang lama', () => {
  const { rerender } = renderToast({ tone: 'info', message: 'Pertama' });
  fireEvent.press(screen.getByTestId('trigger'));
  rerender(
    <SafeAreaProvider initialMetrics={metrics}>
      <ToastProvider>
        <Trigger toast={{ tone: 'error', message: 'Kedua' }} />
      </ToastProvider>
    </SafeAreaProvider>,
  );
  fireEvent.press(screen.getByTestId('trigger'));
  expect(screen.getByText('Kedua')).toBeTruthy();
  expect(screen.queryByText('Pertama')).toBeNull();
});

test('tanpa provider useToast tidak melempar galat (no-op)', () => {
  render(<Trigger toast={{ message: 'x' }} />);
  expect(() => fireEvent.press(screen.getByTestId('trigger'))).not.toThrow();
});

test('planToast: pesan tambah & hapus dari rencana', () => {
  const p = { name: 'Gedung Sate' };
  expect(planToast(p, true, 3)).toEqual({ tone: 'success', message: 'Gedung Sate ditambahkan ke rencana', detail: '3 tempat dipilih' });
  expect(planToast(p, false, 2)).toEqual({ tone: 'remove', message: 'Gedung Sate dihapus dari rencana', detail: '2 tempat tersisa' });
  expect(planToast(p, false, 0).detail).toBe('Rencana masih kosong');
});
