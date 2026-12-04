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
// Mode `editing` menampilkan tombol naik/turun & kunci.
function StopItem({ stop, index, leg, isLast, editing = false, canMoveUp, canMoveDown, onMoveUp, onMoveDown, onToggleLock, onPress }) {
  const locked = Boolean(stop.locked);
  const place = { ...(stop.place_snapshot || {}), name: stopName(stop) };
  const status = locked ? 'dikunci' : stop.wait_min > 0 ? `tunggu ${stop.wait_min} mnt sampai buka` : 'dalam jam buka';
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
          accessibilityLabel={`Stop ${index + 1}, ${place.name}, ${meta}`}
        >
          <PlaceImage place={place} radius={14} style={styles.photo} />
          <View style={styles.body}>
            <View style={styles.titleRow}>
              <AppText variant="title" numberOfLines={1} style={styles.shrink}>
                {place.name}
              </AppText>
              {locked ? <Icon name="lock-closed-outline" size={14} color="accent" /> : null}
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
        </Pressable>

        {editing ? (
          <View style={styles.editRow}>
            <IconButton name="arrow-up" tone="soft" size={36} onPress={onMoveUp} disabled={!canMoveUp} accessibilityLabel="Naikkan urutan" />
            <IconButton name="arrow-down" tone="soft" size={36} onPress={onMoveDown} disabled={!canMoveDown} accessibilityLabel="Turunkan urutan" />
            <View style={styles.flex} />
            <Pressable onPress={onToggleLock} style={[styles.lockBtn, locked ? styles.lockOn : null]} accessibilityRole="switch" accessibilityState={{ checked: locked }}>
              <Icon name={locked ? 'lock-closed' : 'lock-open-outline'} size={16} color={locked ? 'white' : 'accentDark'} />
              <AppText variant="label" color={locked ? 'white' : 'accentDark'}>
                {locked ? 'Dikunci' : 'Kunci'}
              </AppText>
            </Pressable>
          </View>
        ) : null}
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
  editRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14, marginTop: -4 },
  lockBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: COLORS.accentSoft, borderWidth: 1, borderColor: COLORS.accentTint },
  lockOn: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
});

export default memo(StopItem);
