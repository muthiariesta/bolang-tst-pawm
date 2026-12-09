// Rencana menyimpan tempat makan Xplore terpisah dari tempat katalog; count menghitung keduanya.
import { renderHook, act } from '@testing-library/react-native';
import { PlanProvider, usePlan } from '../src/context/PlanContext';

const wrapper = ({ children }) => <PlanProvider>{children}</PlanProvider>;
const food = { id: 21, name: 'Pasar Cihapit', cuisine: 'Makanan berat' };

test('toggleFood menambah lalu menghapus tempat makan', () => {
  const { result } = renderHook(() => usePlan(), { wrapper });
  act(() => result.current.toggleFood(food));
  expect(result.current.isFoodSelected(21)).toBe(true);
  expect(result.current.foods).toEqual([food]);
  act(() => result.current.toggleFood(food));
  expect(result.current.isFoodSelected(21)).toBe(false);
});

test('count = tempat + tempat makan, clear mengosongkan keduanya', () => {
  const { result } = renderHook(() => usePlan(), { wrapper });
  act(() => result.current.add({ id: 'curug-malela', name: 'Curug Malela' }));
  act(() => result.current.toggleFood(food));
  expect(result.current.selectedIds).toEqual(['curug-malela']);
  expect(result.current.count).toBe(2);
  act(() => result.current.clear());
  expect(result.current.count).toBe(0);
  expect(result.current.foods).toEqual([]);
});
