import { View, Pressable, StyleSheet } from 'react-native';
import AppText from './AppText';
import Icon from './Icon';

// Komponen Figma "SectionHeader": judul seksi + aksi "Lihat semua" (opsional).
// meta = teks kecil rata kanan (mis. "3 tempat", "2 rencana").
export default function SectionHeader({ title, count, meta, actionLabel, onAction, style }) {
  return (
    <View style={[styles.row, style]}>
      <AppText variant="h3" style={styles.flex} numberOfLines={1}>
        {title}
        {count != null ? <AppText variant="h3" color="muted">{`  ${count}`}</AppText> : null}
      </AppText>
      {meta ? (
        <AppText variant="bodySm" color="muted">
          {meta}
        </AppText>
      ) : null}
      {actionLabel ? (
        <Pressable onPress={onAction} hitSlop={8} style={styles.action} accessibilityRole="button">
          <AppText variant="label" color="primaryDark">
            {actionLabel}
          </AppText>
          <Icon name="chevron-forward" size={16} color="primaryDark" />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  flex: { flex: 1 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 2 },
});
