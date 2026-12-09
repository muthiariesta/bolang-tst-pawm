// Tombol "Lihat tempat" di pop-up kisah: tempat katalog terkait dicari dari judul atau titik kisah.
import { render, screen, fireEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { findStoryPlace } from '../src/utils/stories';
import { StoryDetailModal } from '../src/components/CultureModals';

const places = [
  { id: 'curug-malela', name: 'Curug Malela', lat: -7.0, lon: 107.21 },
  { id: 'situ-patenggang', name: 'Situ Patenggang', lat: -7.1667, lon: 107.3575 },
  { id: 'gedung-sate', name: 'Gedung Sate', lat: -6.9025, lon: 107.6188 },
];

describe('findStoryPlace', () => {
  test('dari nama tempat di judul kisah', () => {
    expect(findStoryPlace({ title: 'Legenda Curug Malela' }, places).id).toBe('curug-malela');
    expect(findStoryPlace({ title: 'Batu Cinta Situ Patenggang' }, places).id).toBe('situ-patenggang');
  });
  test('dari titik kisah: tempat terdekat dalam 2 km', () => {
    expect(findStoryPlace({ title: 'Kisah tanpa nama tempat', lat: -6.905, lon: 107.62 }, places).id).toBe('gedung-sate');
  });
  test('tidak ada yang cocok → null (tombol tidak tampil)', () => {
    expect(findStoryPlace({ title: 'Bandung Lautan Api', lat: -6.95, lon: 107.7 }, places)).toBe(null);
    expect(findStoryPlace({ title: 'Kisah tanpa lokasi' }, places)).toBe(null);
  });
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const story = { id: 's2', title: 'Legenda Curug Malela', summary: 'Asal-usul Niagara mini.' };

test('pop-up kisah: "Lihat tempat" membuka tempat terkait', () => {
  const onOpen = jest.fn();
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <StoryDetailModal story={story} relatedPlace={places[0]} onOpenPlace={onOpen} onClose={() => {}} />
    </SafeAreaProvider>,
  );
  fireEvent.press(screen.getByTestId('btn-story-place'));
  expect(onOpen).toHaveBeenCalledWith(places[0]);
});

test('pop-up kisah tanpa tempat terkait: tidak ada tombol "Lihat tempat"', () => {
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <StoryDetailModal story={story} onOpenPlace={() => {}} onClose={() => {}} />
    </SafeAreaProvider>,
  );
  expect(screen.queryByTestId('btn-story-place')).toBeNull();
});
