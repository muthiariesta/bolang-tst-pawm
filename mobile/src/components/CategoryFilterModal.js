import { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import AppModal from './AppModal';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS, getTone } from '../theme/colors';
import { RADIUS } from '../theme/spacing';

// Pop-up Filter di Jelajahi (gaya Figma 25): pilih satu kategori dari database
// (Kuliner, Danau, Kawah, Taman, ...). Pilihan baru dipakai setelah "Tampilkan".
//   <CategoryFilterModal visible items={[{ key, label, icon, tone, count }]} selected="danau"
//     onApply={(key) => ...} onReset={...} onClose={...} />
export default function CategoryFilterModal({ visible, items = [], selected, allKey, onApply, onClose }) {
  const [draft, setDraft] = useState(selected);
  useEffect(() => {
    if (visible) setDraft(selected);
  }, [visible, selected]);

  const picked = items.find((i) => i.key === draft);
  const count = picked?.count ?? 0;

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      tone="primary"
      label="Filter"
      labelIcon="options-outline"
      title="Mau ke mana hari ini?"
      highlight={{ strong: picked?.label || 'Semua', text: `${count} hasil` }}
      primary={{ title: count ? `Tampilkan ${count} hasil` : 'Tidak ada hasil', disabled: !count, onPress: () => onApply(draft), testID: 'btn-filter-apply' }}
      secondary={{ title: 'Atur ulang', onPress: () => setDraft(allKey), testID: 'btn-filter-reset' }}
      testID="filter-modal"
    >
      <View style={styles.grid} accessibilityRole="radiogroup">
        {items.map((item) => {
          const on = item.key === draft;
          const t = getTone(item.tone);
          return (
            <Pressable
              key={item.key}
              onPress={() => setDraft(item.key)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${item.label}, ${item.count} hasil`}
              style={({ pressed }) => [styles.tile, on ? styles.tileOn : null, pressed ? styles.pressed : null]}
              testID={`filter-${item.key}`}
            >
              <View style={[styles.icon, { backgroundColor: on ? COLORS.white : t.bg }]}>
                <Icon name={item.icon || 'grid-outline'} size={18} color={t.fg === COLORS.textSecondary ? 'primaryDark' : t.fg} />
              </View>
              <View style={styles.flex}>
                <AppText variant="title" color={on ? 'white' : 'text'} numberOfLines={1}>
                  {item.label}
                </AppText>
                <AppText variant="caption" color={on ? 'white' : 'muted'}>
                  {`${item.count} hasil`}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '48.5%', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: RADIUS.md, backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.border },
  tileOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  pressed: { opacity: 0.8 },
  icon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
});
