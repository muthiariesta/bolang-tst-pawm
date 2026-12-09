import { memo, useState } from 'react';
import { Image, View, Pressable, StyleSheet } from 'react-native';
import AppText from './AppText';
import Badge from './Badge';
import GradientScrim from './GradientScrim';
import { photoCardStyles as card } from './PlacePhotoCard';
import { getFoodImage, getFoodFallbackImage } from '../data/placeImages';
import { CONTEXT_TONE } from '../theme/colors';
import { formatDistance } from '../utils/format';
import { foodStatusLabel } from '../utils/explore';

// Kartu kuliner dari Xplor Bandung (Figma 23 · "Card/PlacePhoto · Kuliner").
// Bentuknya sama dengan PlacePhotoCard agar daftar Jelajahi tidak jomplang:
// foto penuh, badge jenis masakan, nama, lalu "daerah · jarak · status buka".
// Tanpa tombol + karena kuliner tidak masuk itinerary.
//   <FoodPhotoCard food={f} onPress={...} />
// distanceM: jarak dari posisi pengguna (Jelajahi). Bila tidak dikirim, memakai distance_m dari server.
function FoodPhotoCard({ food, onPress, distanceM, height = 200 }) {
  const meters = distanceM !== undefined ? distanceM : food.distance_m;
  const [failed, setFailed] = useState(false);
  const sub = [food.area, meters != null ? formatDistance(meters) : null, foodStatusLabel(food)].filter(Boolean).join(' · ');
  const badge = [food.cuisine || 'Kuliner', food.halal ? 'Halal' : null].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Kuliner ${food.name}${sub ? `, ${sub}` : ''}`}
      style={({ pressed }) => [card.card, { height }, pressed ? card.pressed : null]}
      testID={`food-${food.id ?? food.name}`}
    >
      <Image
        source={failed ? getFoodFallbackImage(food) : getFoodImage(food)}
        onError={() => setFailed(true)}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
      <GradientScrim from={0} to={0.72} start={0.35} />

      <Badge label={badge} tone={CONTEXT_TONE.kuliner} style={card.badge} />

      <View style={card.bottom}>
        <View style={card.text}>
          <AppText variant="h2" color="white" numberOfLines={1}>
            {food.name}
          </AppText>
          {sub ? (
            <AppText variant="bodySm" color="white" numberOfLines={1} style={card.sub}>
              {sub}
            </AppText>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

export default memo(FoodPhotoCard);
