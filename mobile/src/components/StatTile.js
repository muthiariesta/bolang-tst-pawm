import { View, Pressable, StyleSheet } from 'react-native';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS, getTone } from '../theme/colors';
import { RADIUS } from '../theme/spacing';

// Ubin statistik kecil berlatar hijau muda (Detail Tempat: jam buka, lama bawaan, jarak).
// iconSet='mci' untuk ikon MaterialCommunityIcons (mis. 'map-marker-distance').
// onPress opsional: ubin bisa diketuk (mis. jarak "Dari Alun-Alun" → minta izin lokasi),
// ditandai ikon kecil actionIcon di pojok kanan atas.
export default function StatTile({ icon, iconSet, tone = 'green', value, label, onPress, actionIcon = 'locate', accessibilityHint, testID }) {
  const t = getTone(tone);
  const body = (
    <>
      <View style={styles.top}>
        <Icon name={icon} set={iconSet} size={20} color={t.fg} />
        {onPress ? <Icon name={actionIcon} size={16} color={t.fg} /> : null}
      </View>
      <AppText variant="h3" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.value}>
        {value}
      </AppText>
      <AppText variant="caption" color="muted" numberOfLines={1}>
        {label}
      </AppText>
    </>
  );
  if (!onPress) {
    return (
      <View style={styles.tile} accessibilityLabel={`${label}: ${value}`} testID={testID}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed ? styles.pressed : null]}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      accessibilityHint={accessibilityHint}
      testID={testID}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, gap: 4, padding: 14, borderRadius: RADIUS.md + 2, backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryTint, minWidth: 96 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pressed: { opacity: 0.85 },
  value: { marginTop: 8 },
});
