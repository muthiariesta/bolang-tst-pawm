import { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import AppModal from './AppModal';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS } from '../theme/colors';
import { RADIUS } from '../theme/spacing';

export const SPACE_OPTIONS = [
  { key: 'semua', label: 'Semua', desc: 'Tempat dan kuliner', icon: 'apps-outline' },
  { key: 'indoor', label: 'Indoor', desc: 'Dalam ruangan, aman saat hujan', icon: 'home-outline' },
  { key: 'outdoor', label: 'Outdoor', desc: 'Ruang terbuka', icon: 'sunny-outline' },
];

export const spaceLabel = (key) => SPACE_OPTIONS.find((o) => o.key === key)?.label || 'Semua';

export default function SpaceFilterModal({ visible, selected = 'semua', counts = {}, onApply, onClose }) {
  const [draft, setDraft] = useState(selected);
  useEffect(() => {
    if (visible) setDraft(selected);
  }, [visible, selected]);

  const count = counts[draft] ?? 0;

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      tone="primary"
      title="Mau di dalam atau di luar ruangan?"
      primary={{ title: count ? `Tampilkan ${count} hasil` : 'Tidak ada hasil', disabled: !count, onPress: () => onApply(draft), testID: 'btn-filter-apply' }}
      secondary={{ title: 'Atur ulang', onPress: () => setDraft('semua'), testID: 'btn-filter-reset' }}
      testID="filter-modal"
    >
      <View style={styles.list} accessibilityRole="radiogroup">
        {SPACE_OPTIONS.map((o) => {
          const on = o.key === draft;
          const n = counts[o.key] ?? 0;
          return (
            <Pressable
              key={o.key}
              onPress={() => setDraft(o.key)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${o.label}, ${n} hasil`}
              style={({ pressed }) => [styles.row, on ? styles.rowOn : null, pressed ? styles.pressed : null]}
              testID={`filter-${o.key}`}
            >
              <View style={[styles.icon, { backgroundColor: on ? COLORS.white : COLORS.primarySoft }]}>
                <Icon name={o.icon} size={20} color="primaryDark" />
              </View>
              <View style={styles.flex}>
                <AppText variant="title" color={on ? 'white' : 'text'}>
                  {o.label}
                </AppText>
                <AppText variant="caption" color={on ? 'white' : 'muted'} numberOfLines={1}>
                  {o.desc}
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
  list: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: RADIUS.md, backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.border },
  rowOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  pressed: { opacity: 0.8 },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
});
