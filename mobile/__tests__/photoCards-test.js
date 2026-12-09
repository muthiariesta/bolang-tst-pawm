// Kartu foto Jelajahi (Figma 23): tombol + / centang di kartu tempat dan kartu kuliner.
import { render, screen, fireEvent } from '@testing-library/react-native';
import PlacePhotoCard from '../src/components/PlacePhotoCard';
import FoodPhotoCard from '../src/components/FoodPhotoCard';

const place = { id: 'curug-malela', name: 'Curug Malela', category: 'curug', outdoor: true, region_name: 'Rongga' };
const food = { id: 21, name: 'Pasar Cihapit', cuisine: 'Makanan berat', area: 'Bandung Wetan', distance_m: 811, open_now: true, closes_at: '16:00', halal: true };

describe('<PlacePhotoCard />', () => {
  test('belum dipilih: tombol tambah, menekan memanggil onToggleSelect', () => {
    const onToggle = jest.fn();
    render(<PlacePhotoCard place={place} onToggleSelect={onToggle} />);
    const btn = screen.getByLabelText('Tambah Curug Malela ke rencana');
    expect(btn.props.accessibilityState).toMatchObject({ selected: false });
    fireEvent.press(btn);
    expect(onToggle).toHaveBeenCalledWith(place);
  });

  test('sudah dipilih: label berubah menjadi hapus', () => {
    render(<PlacePhotoCard place={place} selected onToggleSelect={() => {}} />);
    expect(screen.getByLabelText('Hapus Curug Malela dari rencana').props.accessibilityState).toMatchObject({ selected: true });
  });
});

describe('<FoodPhotoCard />', () => {
  test('menampilkan jenis masakan, jarak, dan jam tutup; tanpa tombol tambah', () => {
    const onPress = jest.fn();
    render(<FoodPhotoCard food={food} onPress={onPress} />);
    expect(screen.getByText('Pasar Cihapit')).toBeTruthy();
    expect(screen.getByText('Makanan berat · Halal')).toBeTruthy();
    expect(screen.getByText('Bandung Wetan · 811 m · Buka s.d. 16.00')).toBeTruthy();
    expect(screen.queryByLabelText(/ke rencana/)).toBeNull();
    fireEvent.press(screen.getByTestId('food-21'));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('<FoodPhotoCard /> dengan tombol tambah (tempat makan masuk itinerary)', () => {
  test('belum dipilih: tombol tambah, menekan memanggil onToggleSelect dengan data kuliner', () => {
    const onToggle = jest.fn();
    render(<FoodPhotoCard food={food} onToggleSelect={onToggle} />);
    const btn = screen.getByLabelText('Tambah Pasar Cihapit ke rencana');
    expect(btn.props.accessibilityState).toMatchObject({ selected: false });
    fireEvent.press(btn);
    expect(onToggle).toHaveBeenCalledWith(food);
  });

  test('sudah dipilih: label berubah menjadi hapus', () => {
    render(<FoodPhotoCard food={food} selected onToggleSelect={() => {}} />);
    expect(screen.getByLabelText('Hapus Pasar Cihapit dari rencana').props.accessibilityState).toMatchObject({ selected: true });
  });
});
