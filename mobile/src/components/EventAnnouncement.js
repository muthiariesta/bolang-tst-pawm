import { View, Pressable, StyleSheet } from 'react-native';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS, getTone, CONTEXT_TONE } from '../theme/colors';
import { relativeDayLabel } from '../utils/format';

// Pengumuman acara budaya (Kalender Budaya). Tidak tampil bila tidak ada acara.
//   <EventAnnouncement title="Ada acara minggu ini" events={[...]} onPressEvent={(e) => ...} />
export default function EventAnnouncement({ title = 'Ada acara budaya', events = [], max = 3, onPressEvent, style }) {
  if (!events.length) return null;
  const t = getTone(CONTEXT_TONE.acara);
  const shown = events.slice(0, max);
  const more = events.length - shown.length;

  return (
    <View style={[styles.box, { backgroundColor: t.bg }, style]} accessibilityRole="summary">
      <View style={styles.head}>
        <Icon name="megaphone-outline" size={18} color={t.fg} />
        <AppText variant="title" color={t.fg} style={styles.flex}>
          {title}
        </AppText>
      </View>
      {shown.map((e) => (
        <Pressable
          key={e.id || e.title}
          onPress={onPressEvent ? () => onPressEvent(e) : undefined}
          disabled={!onPressEvent}
          accessibilityRole={onPressEvent ? 'button' : undefined}
          accessibilityLabel={`${e.title}, ${relativeDayLabel(e.date)}`}
          style={({ pressed }) => [styles.item, pressed ? styles.pressed : null]}
        >
          <View style={[styles.dot, { backgroundColor: t.fg }]} />
          <AppText variant="bodySm" style={styles.flex} numberOfLines={1}>
            {e.title}
          </AppText>
          <AppText variant="caption" color={t.fg}>
            {[relativeDayLabel(e.date), e.time].filter(Boolean).join(' · ')}
          </AppText>
        </Pressable>
      ))}
      {more > 0 ? (
        <AppText variant="caption" color={t.fg}>
          {`+${more} acara lainnya`}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 14, padding: 12, gap: 8, borderWidth: 1, borderColor: COLORS.border },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28, paddingVertical: 2, borderRadius: 8, backgroundColor: COLORS.card, paddingHorizontal: 10 },
  pressed: { opacity: 0.7 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
