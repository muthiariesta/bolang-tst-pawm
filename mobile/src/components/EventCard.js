import { memo } from 'react';
import { View, StyleSheet } from 'react-native';
import AppText from './AppText';
import Card from './Card';
import Icon from './Icon';
import { getTone, CONTEXT_TONE } from '../theme/colors';
import { dayOfMonth, monthShort, relativeDayLabel } from '../utils/format';

// Satu acara dari Kalender Budaya, dengan kotak tanggal di kiri seperti lembar kalender.
// Bila bisa ditekan (onPress), ada chevron di kanan seperti ContextCard.
//   <EventCard event={{ title, date: '2026-11-29', time: '19:00', summary }} onPress={...} />
function EventCard({ event, onPress, showSummary = true }) {
  const t = getTone(CONTEXT_TONE.acara);
  const when = [relativeDayLabel(event.date), event.time].filter(Boolean).join(' · ');
  return (
    <Card onPress={onPress} padding={12} accessibilityLabel={`${event.title}, ${when}`}>
      <View style={styles.row}>
        <View style={[styles.date, { backgroundColor: t.bg }]}>
          <AppText variant="h3" color={t.fg} style={styles.day}>
            {dayOfMonth(event.date)}
          </AppText>
          <AppText variant="caption" color={t.fg}>
            {monthShort(event.date)}
          </AppText>
        </View>
        <View style={styles.body}>
          <AppText variant="title" numberOfLines={2}>
            {event.title}
          </AppText>
          <AppText variant="caption" color={t.fg}>
            {when}
          </AppText>
          {showSummary && event.summary ? (
            <AppText variant="bodySm" color="textSecondary" numberOfLines={2}>
              {event.summary}
            </AppText>
          ) : null}
        </View>
        {onPress ? <Icon name="chevron-forward" size={18} color="muted" /> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  date: { width: 52, height: 56, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  day: { lineHeight: 24 },
  body: { flex: 1, gap: 3 },
});

export default memo(EventCard);
