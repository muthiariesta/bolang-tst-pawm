import { useRef, useState } from 'react';
import { View, Animated, PanResponder, StyleSheet } from 'react-native';
import { moveWithLocks } from '../utils/itinerary';
import { SHADOW } from '../theme/spacing';

// Daftar yang bisa diurutkan dengan seret & lepas (drag and drop), tanpa library tambahan
// (PanResponder + Animated bawaan React Native, jalan di Expo Go).
// Seret dimulai dari "pegangan" (dragHandlers disebar ke ikon ≡ di tiap item).
// Item terkunci (isLocked) tidak bisa diseret DAN tidak ikut bergeser saat item lain dipindah.
//   <DraggableList items={stops} keyOf={(s) => s.id} isLocked={(s) => s.locked}
//     onReorder={(next) => ...} onDragChange={(active) => setScroll(!active)}
//     renderItem={(item, index, { dragHandlers, active }) => <Row ... handle={<View {...dragHandlers} />} />} />
export default function DraggableList({ items, keyOf, isLocked = (x) => Boolean(x?.locked), renderItem, onReorder, onDragChange }) {
  const tops = useRef([]); // posisi y tiap item (onLayout)
  const heights = useRef([]);
  const [drag, setDrag] = useState(null); // { from, to }
  const dy = useRef(new Animated.Value(0)).current;
  const latest = useRef({ items, drag: null });
  // props terbaru disimpan di ref supaya PanResponder (dibuat sekali per baris) selalu memakai nilai terkini
  Object.assign(latest.current, { items, isLocked, onReorder, onDragChange });
  const responders = useRef({});

  // indeks tujuan dari posisi tengah item yang diseret
  const targetFor = (from, offset) => {
    const center = (tops.current[from] || 0) + (heights.current[from] || 0) / 2 + offset;
    let to = 0;
    tops.current.forEach((top, i) => {
      if (top != null && center > top) to = i;
    });
    return to;
  };

  const finish = (commit) => {
    const d = latest.current.drag;
    latest.current.drag = null;
    setDrag(null);
    dy.setValue(0);
    latest.current.onDragChange?.(false);
    if (commit && d && d.to !== d.from) {
      const next = moveWithLocks(latest.current.items, d.from, d.to, latest.current.isLocked);
      if (next !== latest.current.items) latest.current.onReorder?.(next);
    }
  };

  // satu PanResponder per baris, dibuat sekali: membuat ulang saat render akan mereset gestur yang sedang berjalan
  const handlersFor = (index) => {
    if (!responders.current[index]) responders.current[index] = createResponder(index);
    return responders.current[index];
  };
  const createResponder = (index) =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => !latest.current.isLocked(latest.current.items[index]),
      onMoveShouldSetPanResponder: () => !latest.current.isLocked(latest.current.items[index]),
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        latest.current.drag = { from: index, to: index };
        setDrag({ from: index, to: index });
        latest.current.onDragChange?.(true);
      },
      onPanResponderMove: (_, g) => {
        dy.setValue(g.dy);
        const to = targetFor(index, g.dy);
        if (latest.current.drag && latest.current.drag.to !== to) {
          latest.current.drag = { from: index, to };
          setDrag({ from: index, to });
        }
      },
      onPanResponderRelease: () => finish(true),
      onPanResponderTerminate: () => finish(false),
    }).panHandlers;

  // urutan sementara selama diseret → item lain bergeser ke slot barunya (item terkunci diam)
  const preview = drag ? moveWithLocks(items, drag.from, drag.to, isLocked) : items;
  const offsetOf = (item, index) => {
    if (!drag || index === drag.from) return 0;
    const newIndex = preview.indexOf(item);
    return (tops.current[newIndex] ?? 0) - (tops.current[index] ?? 0);
  };

  return (
    <View>
      {items.map((item, index) => {
        const active = drag?.from === index;
        return (
          <Animated.View
            key={keyOf(item, index)}
            onLayout={(e) => {
              tops.current[index] = e.nativeEvent.layout.y;
              heights.current[index] = e.nativeEvent.layout.height;
            }}
            style={[active ? styles.active : null, { transform: [{ translateY: active ? dy : offsetOf(item, index) }] }]}
          >
            {renderItem(item, index, { dragHandlers: handlersFor(index), active, locked: isLocked(item) })}
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  active: { zIndex: 10, elevation: 8, opacity: 0.95, ...SHADOW.float },
});
