import { Image, View, StyleSheet } from 'react-native';
import AppText from './AppText';
import IconButton from './IconButton';
import PlaceImage from './PlaceImage';
import { COLORS } from '../theme/colors';
import { getCategory } from '../data/categories';
import { summarizeHours } from '../utils/openingHours';

// Baris "Tempat terpilih" versi timeline di Buat Itinerary: titik + garis, foto, nama,
// "kategori · jam buka", dan tombol × untuk menghapus.
// Untuk tempat makan Xplore: kirim imageSource (foto lokal per jenis masakan) dan meta sendiri.
export default function SelectedPlaceRow({ place, index, isLast = false, onRemove, imageSource, meta: metaOverride, testIDPrefix = 'remove' }) {
  const meta = metaOverride ?? [place.category ? getCategory(place.category).label : null, place.opening_hours ? summarizeHours(place.opening_hours) : null].filter(Boolean).join(' · ');
  return (
    <View style={styles.row}>
      <View style={styles.rail}>
        <View style={styles.dot} />
        {!isLast ? <View style={styles.line} /> : null}
      </View>
      {imageSource ? <Image source={imageSource} style={[styles.photo, styles.photoRadius]} resizeMode="cover" /> : <PlaceImage place={place} style={styles.photo} radius={14} />}
      <View style={styles.body}>
        <AppText variant="title" numberOfLines={1}>
          {place.name || place.id}
        </AppText>
        {meta ? (
          <AppText variant="bodySm" color="textSecondary" numberOfLines={1}>
            {meta}
          </AppText>
        ) : null}
      </View>
      <IconButton name="close" tone="clear" color="muted" size={36} iconSize={18} onPress={onRemove} accessibilityLabel={`Hapus ${place.name || place.id}`} testID={`${testIDPrefix}-${index}`} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: 78 },
  rail: { width: 14, alignItems: 'center', alignSelf: 'stretch', paddingTop: 21 },
  dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: COLORS.primary, borderWidth: 2, borderColor: COLORS.card },
  line: { flex: 1, width: 2, marginTop: 4, borderRadius: 1, backgroundColor: COLORS.primaryLight },
  photo: { width: 56, height: 56 },
  photoRadius: { borderRadius: 14 },
  body: { flex: 1, gap: 3, paddingTop: 6 },
});
