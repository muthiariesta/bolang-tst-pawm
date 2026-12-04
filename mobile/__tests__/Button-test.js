import { render, screen, fireEvent } from '@testing-library/react-native';
import Button from '../src/components/Button';

describe('<Button />', () => {
  test('menampilkan judul tombol', async () => {
    await render(<Button title="Susun rencana" onPress={() => {}} />);
    expect(screen.getByText('Susun rencana')).toBeTruthy();
  });

  test('memanggil onPress saat ditekan', async () => {
    const onPress = jest.fn(); // fungsi tiruan (mock)
    await render(<Button title="Simpan" onPress={onPress} />);
    await fireEvent.press(screen.getByText('Simpan'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('tidak bereaksi saat disabled', async () => {
    const onPress = jest.fn();
    await render(<Button title="Kirim" onPress={onPress} disabled />);
    await fireEvent.press(screen.getByText('Kirim'));
    expect(onPress).not.toHaveBeenCalled();
  });

  test('loading menampilkan indikator dan tidak bisa ditekan', async () => {
    const onPress = jest.fn();
    await render(<Button title="Masuk" onPress={onPress} loading testID="btn" />);
    expect(screen.getByTestId('button-loading')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('btn'));
    expect(onPress).not.toHaveBeenCalled();
  });
});
