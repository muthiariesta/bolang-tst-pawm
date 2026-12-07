import { useState } from 'react';
import { Image, StyleSheet } from 'react-native';
import { getPlaceImage, getFallbackImage } from '../data/placeImages';
import { COLORS } from '../theme/colors';

// Foto tempat: photo.url dari API, atau foto lokal per kategori. Ukuran wajib dari style.
// Kalau foto dari internet gagal dimuat, kartu memakai foto kategori supaya tidak kosong.
export default function PlaceImage({ place, style, radius = 16 }) {
  const [failed, setFailed] = useState(false);
  const source = failed ? getFallbackImage(place) : getPlaceImage(place);
  return (
    <Image
      source={source}
      onError={(e) => {
        if (__DEV__) console.warn(`[PlaceImage] ${place?.id}: ${e?.nativeEvent?.error || 'gagal memuat'} (${source?.uri})`);
        setFailed(true);
      }}
      style={[styles.img, { borderRadius: radius }, style]}
      resizeMode="cover"
      accessibilityIgnoresInvertColors
      accessible
      accessibilityLabel={place?.name ? `Foto ${place.name}` : 'Foto tempat'}
    />
  );
}

const styles = StyleSheet.create({
  img: { backgroundColor: COLORS.primaryTint },
});
