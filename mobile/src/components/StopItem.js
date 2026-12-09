import { memo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import AppText from './AppText';
import Icon from './Icon';
import IconButton from './IconButton';
import PlaceImage from './PlaceImage';
import { COLORS } from '../theme/colors';
import { formatDistance, formatDuration } from '../utils/format';
import { stopName } from '../utils/itinerary';

// Komponen Figma "Item/Stop" versi timeline (US-02, US-03, US-04):
// jalur titik di kiri, foto, nama (+ gembok bila dikunci), "jam · lama · status", lalu jarak ke stop berikutnya.
// Mode `editing`: tombol gembok (terbuka/tertutup, tanpa tulisan) & pegangan ≡ untuk diseret (dragHandlers
// dari DraggableList). Stop terkunci tidak punya pegangan karena posisinya tidak bisa dipindah.
function StopItem({ stop, index, leg, isLast, editing = false, dragHandlers, active = false, onToggleLock, onPress }) {
  const locked = Boolean(stop.locked);
  const place = { ...(stop.place_snapshot || {}), name: stopName(stop) };
  const status = stop.wait_min > 0 ? `tunggu ${stop.wait_min} mnt sampai buka` : 'dalam jam buka';
  const meta = [stop.start_time || stop.arrival_time || '--:--', `${stop.visit_min} mnt`, status].join(' · ');
  const dotColor = locked ? COLORS.accent : COLORS.primary;

  return (
    <View style={styles.row}>
      <View style={styles.rail}>
        <View style={[styles.dot, { backgroundColor: dotColor }]} />
        {!isLast ? <View style={styles.line} /> : null}
      </View>

      <View style={styles.flex}>
        <Pressable
          onPress={onPress}
          disabled={!onPress || editing}
          style={({ pressed }) => [styles.main, pressed ? styles.pressed : null]}
          accessibilityRole={onPress && !editing ? 'button' : undefined}
          accessibilityLabel={`Stop ${index + 1}, ${place.name}${locked ? ', posisi terkunci' : ''}, ${meta}`}
        >
          <PlaceImage place={place} radius={14} style={styles.photo} />
          <View style={styles.body}>
            <View style={styles.titleRow}>
              <AppText variant="title" numberOfLines={1} style={styles.shrink}>
                {place.name}
              </AppText>
              {locked && !editing ? <Icon name="lock-closed" size={14} color="accent" /> : null}
            </View>
            <AppText variant="bodySm" color="textSecondary" numberOfLines={1}>
              {meta}
            </AppText>
            {!isLast && leg ? (
              <View style={styles.leg}>
                <Icon name="git-commit-outline" size={13} color="primaryDark" />
                <AppText variant="caption" color="primaryDark" numberOfLines={1} style={styles.shrink}>
                  {`${formatDistance(leg.distance_m)} · ${formatDuration(leg.duration_s)} ke stop berikutnya${leg.source === 'estimate' ? ' (perkiraan)' : ''}`}
                </AppText>
              </View>
            ) : null}
          </View>
          {editing ? (
            <View style={styles.editTools}>
              <IconButton
                name={locked ? 'lock-closed' : 'lock-open-outline'}
                tone={locked ? 'primary' : 'soft'}
                style={locked ? styles.lockOn : null}
                color={locked ? COLORS.white : COLORS.accentDark}
                size={38}
                onPress={onToggleLock}
                accessibilityLabel={locked ? `Buka kunci posisi ${place.name}` : `Kunci posisi ${place.name}`}
                testID={`lock-${index}`}
              />
              {locked ? (
                <View style={styles.handle} />
              ) : (
                <View {...dragHandlers} style={[styles.handle, active ? styles.handleActive : null]} accessibilityLabel={`Seret untuk memindahkan ${place.name}`} testID={`drag-${index}`}>
                  <Icon name="reorder-three" size={26} color={active ? 'primaryDark' : 'muted'} />
                </View>
              )}
            </View>
          ) : null}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  rail: { width: 14, alignItems: 'center', paddingTop: 23 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: COLORS.card },
  line: { flex: 1, width: 2, marginTop: 4, marginBottom: -10, borderRadius: 1, backgroundColor: COLORS.primaryLight },
  flex: { flex: 1 },
  main: { flexDirection: 'row', gap: 12, paddingBottom: 14 },
  pressed: { opacity: 0.75 },
  photo: { width: 60, height: 60 },
  body: { flex: 1, gap: 3, justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  leg: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 },
  editTools: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'center' },
  lockOn: { backgroundColor: COLORS.accent },
  handle: { width: 40, height: 48, alignItems: 'center', justifyContent: 'center' },
  handleActive: { backgroundColor: COLORS.primarySoft, borderRadius: 12 },
});

export default memo(StopItem);
