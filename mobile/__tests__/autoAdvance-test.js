// Carousel acara (banner & pop-up pengumuman) bergeser sendiri tiap 5 detik.
import { renderHook, act } from '@testing-library/react-native';
import useAutoAdvance from '../src/hooks/useAutoAdvance';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('memanggil onTick tiap 5 detik', () => {
  const onTick = jest.fn();
  renderHook(() => useAutoAdvance(onTick, { interval: 5000 }));
  act(() => jest.advanceTimersByTime(4999));
  expect(onTick).not.toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(1));
  expect(onTick).toHaveBeenCalledTimes(1);
  act(() => jest.advanceTimersByTime(10000));
  expect(onTick).toHaveBeenCalledTimes(3);
});

test('diam bila tidak aktif (mis. hanya 1 acara atau pop-up tertutup)', () => {
  const onTick = jest.fn();
  renderHook(() => useAutoAdvance(onTick, { enabled: false }));
  act(() => jest.advanceTimersByTime(20000));
  expect(onTick).not.toHaveBeenCalled();
});

test('berhenti selama digeser, lalu hitungan 5 detik mulai dari awal', () => {
  const onTick = jest.fn();
  const { result } = renderHook(() => useAutoAdvance(onTick, { interval: 5000 }));
  act(() => jest.advanceTimersByTime(3000));
  act(() => result.current.pause());
  act(() => jest.advanceTimersByTime(10000));
  expect(onTick).not.toHaveBeenCalled();
  act(() => result.current.resume());
  act(() => jest.advanceTimersByTime(4999));
  expect(onTick).not.toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(1));
  expect(onTick).toHaveBeenCalledTimes(1);
});
