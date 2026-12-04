import { render, screen, fireEvent } from '@testing-library/react-native';
import CustomInput from '../src/components/CustomInput';

describe('<CustomInput />', () => {
  test('menampilkan label dan pesan error', async () => {
    await render(<CustomInput label="Email" value="sari@" onChangeText={() => {}} error="Format email tidak valid" />);
    expect(screen.getByText('Email')).toBeTruthy();
    expect(screen.getByText('Format email tidak valid')).toBeTruthy();
  });

  test('meneruskan ketikan ke onChangeText', async () => {
    const onChangeText = jest.fn();
    await render(<CustomInput placeholder="Cari tempat" onChangeText={onChangeText} testID="search" />);
    await fireEvent.changeText(screen.getByTestId('search'), 'curug');
    expect(onChangeText).toHaveBeenCalledWith('curug');
  });
});
