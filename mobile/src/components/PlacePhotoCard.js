import { memo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import AppText from './AppText';
import Badge from './Badge';
import CategoryBadge from './CategoryBadge';
import GradientScrim from './GradientScrim';
import Icon from './Icon';
import PlaceImage from './PlaceImage';
import { COLORS } from '../theme/colors';
import { SHADOW } from '../theme/spacing';
import { formatDistance } from '../utils/format';

// Komponen Figma "Card/PlacePhoto" (Jelajahi — kartu foto): foto penuh, badge kategori,
// nama + wilayah · jarak di atas gradasi, dan tombol hati = tambah/hapus dari rencana.
//   <PlacePhotoCard place={p} distanceM={2100} selected onPress={...} onToggleSelect={...} />
function PlacePhotoCard({ place, distanceM, selected = false, onPress, onToggleSelect, height = 200 }) {
  const sub = [place.region_name || place.region_code, distanceM != null ? formatDistance(distanceM) : null].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Buka ${place.name}${sub ? `, ${sub}` : ''}`}
      style={({ pressed }) => [styles.card, { height }, pressed ? styles.pressed : null]}
      testID={`place-${place.id}`}
    >
      <PlaceImage place={place} radius={0} style={StyleSheet.absoluteFill} />
      <GradientScrim from={0} to={0.72} start={0.35} />

      {place.outdoor ? <Badge label="Ruang terbuka" tone="green" style={styles.badge} /> : <CategoryBadge category={place.category} style={styles.badge} />}

      <View style={styles.bottom}>
        <View style={styles.text}>
          <AppText variant="h2" color="white" numberOfLines={1}>
            {place.name}
          </AppText>
          {sub ? (
            <AppText variant="bodySm" color="white" numberOfLines={1} style={styles.sub}>
              {sub}
            </AppText>
          ) : null}
        </View>
        {onToggleSelect ? (
          <Pressable
            onPress={() => onToggleSelect(place)}
            hitSlop={8}
            style={styles.heart}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={selected ? `Hapus ${place.name} dari rencana` : `Tambah ${place.name} ke rencana`}
            testID={`toggle-${place.id}`}
          >
            <Icon name={selected ? 'heart' : 'heart-outline'} size={20} color={selected ? COLORS.accentTint : COLORS.white} />
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', borderRadius: 24, overflow: 'hidden', backgroundColor: COLORS.primaryTint, ...SHADOW.card },
  pressed: { opacity: 0.92 },
  badge: { position: 'absolute', top: 16, left: 16 },
  bottom: { position: 'absolute', left: 18, right: 14, bottom: 16, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  text: { flex: 1, gap: 2 },
  sub: { opacity: 0.92 },
  heart: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.scrimSoft },
});

export default memo(PlacePhotoCard);
