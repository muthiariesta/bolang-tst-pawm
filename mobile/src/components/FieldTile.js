import { View, Pressable, StyleSheet } from 'react-native';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS } from '../theme/colors';
import { MIN_TOUCH } from '../theme/layout';

// Kotak isian ringkas: ikon + label kecil + nilai (Figma Buat Itinerary: Titik awal, Tanggal, Durasi).
// Ketuk untuk membuka pengubah nilainya.
//   <FieldTile icon="calendar-outline" label="Tanggal" value="29 Nov 2026" onPress={...} error="..." />
export default function FieldTile({ icon, label, value, placeholder = 'Pilih', onPress, error, active = false, style, testID }) {
  return (
    <View style={[styles.wrap, style]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || placeholder}`}
        style={({ pressed }) => [styles.tile, active ? styles.active : null, error ? styles.error : null, pressed ? styles.pressed : null]}
        testID={testID}
      >
        <View style={styles.icon}>
          <Icon name={icon} size={18} color="primaryDark" />
        </View>
        <View style={styles.text}>
          <AppText variant="caption" color="muted">
            {label}
          </AppText>
          <AppText variant="title" color={value ? 'text' : 'muted'} numberOfLines={1}>
            {value || placeholder}
          </AppText>
        </View>
      </Pressable>
      {error ? (
        <AppText variant="caption" color="danger">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4 },
  tile: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10, minHeight: MIN_TOUCH + 12, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  active: { borderColor: COLORS.primary },
  error: { borderColor: COLORS.danger },
  pressed: { opacity: 0.8 },
  icon: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primarySoft },
  text: { flex: 1, gap: 1 },
});
