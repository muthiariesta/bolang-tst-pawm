import { View, Pressable, ScrollView, StyleSheet } from 'react-native';
import AppText from './AppText';
import { COLORS } from '../theme/colors';
import { MIN_TOUCH } from '../theme/layout';

// Tab teks dengan titik ungu di bawah tab aktif (Figma: Detail Tempat, Detail Itinerary, Rencana saya).
//   <UnderlineTabs items={[{ key: 'ringkasan', label: 'Ringkasan' }]} value="ringkasan" onChange={setTab} />
export default function UnderlineTabs({ items, value, onChange, style }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.row, style]} accessibilityRole="tablist">
      {items.map((item) => {
        const active = item.key === value;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            hitSlop={8}
            style={styles.tab}
            testID={`tab-${item.key}`}
          >
            <AppText variant="title" color={active ? 'primaryDark' : 'muted'}>
              {item.label}
            </AppText>
            <View style={[styles.dot, { backgroundColor: active ? COLORS.accent : 'transparent' }]} />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 26, alignItems: 'flex-start' },
  tab: { alignItems: 'center', gap: 6, minHeight: MIN_TOUCH - 8 },
  dot: { width: 5, height: 5, borderRadius: 3 },
});
