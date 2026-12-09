import { View, Pressable, StyleSheet } from 'react-native';
import AppText from './AppText';
import { COLORS } from '../theme/colors';
import { MIN_TOUCH } from '../theme/layout';

// Tab lebar sama dengan garis bawah (Figma "Tab Tempat / Agen (admin)" di 66 & 67):
// tab aktif hijau dengan garis 3 dp, tab lain abu-abu dengan garis tipis.
//   <LineTabs items={[{ key: 'tempat', label: 'Tempat' }, { key: 'agen', label: 'Agen' }]} value={tab} onChange={setTab} />
export default function LineTabs({ items, value, onChange, style }) {
  return (
    <View style={[styles.row, style]} accessibilityRole="tablist">
      {items.map((item) => {
        const active = item.key === value;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            style={styles.tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            testID={`linetab-${item.key}`}
          >
            <View style={styles.labelWrap}>
              <AppText variant="title" color={active ? 'primaryDark' : 'muted'}>
                {item.label}
              </AppText>
            </View>
            <View style={active ? styles.lineOn : styles.line} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  tab: { flex: 1, alignItems: 'stretch', minHeight: MIN_TOUCH },
  labelWrap: { alignItems: 'center', paddingTop: 10, paddingBottom: 12 },
  line: { height: 1, backgroundColor: COLORS.border },
  lineOn: { height: 3, borderRadius: 2, backgroundColor: COLORS.primaryDark },
});
