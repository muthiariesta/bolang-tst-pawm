import { memo } from 'react';
import { View, StyleSheet } from 'react-native';
import AppText from './AppText';
import Badge from './Badge';
import Card from './Card';
import Icon from './Icon';
import IconButton from './IconButton';
import PlaceImage from './PlaceImage';
import { COLORS } from '../theme/colors';

// Baris kartu dengan foto kecil: dipakai untuk "Rencana saya" dan "Template publik".
// onLongPress opsional. onDelete opsional → ikon tempat sampah di kanan kartu (mis. hapus itinerary).
// metaIcon opsional (mis. 'calendar-outline'); status tampil sebagai badge pil.
//   <ListRowCard place={coverPlace} title="..." meta="6 Des · 4 tempat" metaIcon="calendar-outline" status={{label:'Draft', tone:'purple'}} />
function ListRowCard({ place, title, titleIcon, meta, metaIcon, status, onPress, onLongPress, onDelete, testID }) {
  return (
    <Card elevated padding={10} radius={18} onPress={onPress} onLongPress={onLongPress} testID={testID} accessibilityLabel={title}>
      <View style={styles.row}>
        <PlaceImage place={place} style={styles.thumb} radius={14} />
        <View style={styles.body}>
          <View style={styles.titleRow}>
            <AppText variant="title" numberOfLines={1} style={styles.shrink}>
              {title}
            </AppText>
            {titleIcon ? <Icon name={titleIcon} size={14} color="accent" /> : null}
          </View>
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
        {onDelete ? (
          <IconButton name="trash-outline" tone="clear" color={COLORS.danger} size={40} onPress={onDelete} accessibilityLabel={`Hapus ${title}`} testID={testID ? `${testID}-delete` : undefined} />
        ) : onPress ? (
          <Icon name="chevron-forward" size={18} color="muted" />
        ) : null}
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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  badge: { alignSelf: 'flex-start' },
});

export default memo(ListRowCard);
