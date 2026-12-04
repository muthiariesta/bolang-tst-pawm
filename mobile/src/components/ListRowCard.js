import { memo } from 'react';
import { View, StyleSheet } from 'react-native';
import AppText from './AppText';
import Badge from './Badge';
import Card from './Card';
import Icon from './Icon';
import PlaceImage from './PlaceImage';

// Baris kartu dengan foto kecil: dipakai untuk "Rencana saya" dan "Template publik".
// onLongPress opsional (mis. tekan lama untuk menghapus itinerary).
// metaIcon opsional (mis. 'calendar-outline'); status tampil sebagai badge pil.
//   <ListRowCard place={coverPlace} title="..." meta="6 Des · 4 tempat" metaIcon="calendar-outline" status={{label:'Draft', tone:'purple'}} />
function ListRowCard({ place, title, meta, metaIcon, status, onPress, onLongPress, testID }) {
  return (
    <Card elevated padding={10} radius={18} onPress={onPress} onLongPress={onLongPress} testID={testID} accessibilityLabel={title}>
      <View style={styles.row}>
        <PlaceImage place={place} style={styles.thumb} radius={14} />
        <View style={styles.body}>
          <AppText variant="title" numberOfLines={1}>
            {title}
          </AppText>
          {meta ? (
            <View style={styles.meta}>
              {metaIcon ? <Icon name={metaIcon} size={14} color="textSecondary" /> : null}
              <AppText variant="bodySm" color="textSecondary" numberOfLines={1} style={styles.flex}>
                {meta}
              </AppText>
            </View>
          ) : null}
          {status ? <Badge label={status.label} tone={status.tone} style={styles.badge} /> : null}
        </View>
        {onPress ? <Icon name="chevron-forward" size={18} color="muted" /> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 72, height: 72 },
  body: { flex: 1, gap: 4 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flex: { flex: 1 },
  badge: { alignSelf: 'flex-start' },
});

export default memo(ListRowCard);
