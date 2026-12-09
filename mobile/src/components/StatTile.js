import { View, StyleSheet } from 'react-native';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS, getTone } from '../theme/colors';
import { RADIUS } from '../theme/spacing';

// Ubin statistik kecil berlatar hijau muda (Detail Tempat: jam buka, lama bawaan, jarak).
// iconSet='mci' untuk ikon MaterialCommunityIcons (mis. 'map-marker-distance').
export default function StatTile({ icon, iconSet, tone = 'green', value, label }) {
  const t = getTone(tone);
  return (
    <View style={styles.tile} accessibilityLabel={`${label}: ${value}`}>
      <Icon name={icon} set={iconSet} size={20} color={t.fg} />
      <AppText variant="h3" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.value}>
        {value}
      </AppText>
      <AppText variant="caption" color="muted" numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, gap: 4, padding: 14, borderRadius: RADIUS.md + 2, backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryTint, minWidth: 96 },
  value: { marginTop: 8 },
});
