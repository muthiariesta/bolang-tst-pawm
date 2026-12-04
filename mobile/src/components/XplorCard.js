import { View, ActivityIndicator, StyleSheet } from 'react-native';
import AppText from './AppText';
import Badge from './Badge';
import Card from './Card';
import IconBox from './IconBox';
import { COLORS } from '../theme/colors';
import { formatDistance } from '../utils/format';

// Satu kartu ringkas kuliner dari Xplor Bandung (Hubungan ACL → NearbyFood).
// Jika layanan mati, kartu menampilkan pesan singkat tanpa mengganggu katalog.
//   <XplorCard items={food} loading={false} error={null} onPressItem={(f) => ...} />
export default function XplorCard({ items = [], loading, error, onPressItem, title = 'Kuliner pilihan sekitar kota' }) {
  return (
    <Card elevated padding={14} radius={18}>
      <View style={styles.head}>
        <IconBox name="restaurant-outline" tone="green" size={40} iconSize={20} />
        <View style={styles.flex}>
          <AppText variant="title">{title}</AppText>
          <AppText variant="caption" color="muted">
            Dari Xplor Bandung
          </AppText>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color={COLORS.primary} style={styles.state} />
      ) : error ? (
        <AppText variant="bodySm" color="textSecondary" style={styles.state}>
          Xplor Bandung sedang tidak tersedia. Katalog Tempat tetap bisa dipakai.
        </AppText>
      ) : items.length ? (
        <View style={styles.list}>
          {items.map((f, i) => (
            <Card key={f.id || f.name} padding={0} style={[styles.item, i === 0 ? styles.first : null]} onPress={onPressItem ? () => onPressItem(f) : undefined} accessibilityLabel={f.name}>
              <View style={styles.itemRow}>
                <View style={styles.flex}>
                  <AppText variant="label" numberOfLines={1}>
                    {f.name}
                  </AppText>
                  <AppText variant="caption" color="textSecondary" numberOfLines={1}>
                    {[f.cuisine, f.distance_m != null ? formatDistance(f.distance_m) : null].filter(Boolean).join(' · ')}
                  </AppText>
                </View>
                <Badge label={f.open_now === false ? 'Tutup' : 'Buka'} tone={f.open_now === false ? 'neutral' : 'green'} />
              </View>
            </Card>
          ))}
        </View>
      ) : (
        <AppText variant="bodySm" color="textSecondary" style={styles.state}>
          Belum ada data kuliner di sekitar sini.
        </AppText>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  state: { marginTop: 12 },
  list: { marginTop: 10 },
  item: { borderWidth: 0, borderRadius: 0, borderTopWidth: 1, borderTopColor: COLORS.border },
  first: { borderTopWidth: 0 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, minHeight: 44 },
});
