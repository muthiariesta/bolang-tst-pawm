import { View, Pressable, StyleSheet } from 'react-native';
import AgentAvatar from './AgentAvatar';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS } from '../theme/colors';
import { RADIUS, SHADOW } from '../theme/spacing';
import { formatRupiah } from '../utils/format';

// Komponen Figma "Card/Agen" (57 · Pilih Agen Wisata): inisial, nama + lencana mitra,
// layanan, harga per grup, tombol Hubungi & Pilih. selected → garis hijau.
export default function AgentCard({ agent, selected = false, onContact, onSelect }) {
  return (
    <View style={[styles.card, selected ? styles.cardOn : null]} testID={`agent-${agent.id}`}>
      <View style={styles.head}>
        <AgentAvatar agent={agent} />
        <View style={styles.flex}>
          <View style={styles.nameRow}>
            <AppText variant="title" numberOfLines={1} style={styles.shrink}>
              {agent.name}
            </AppText>
            <Icon name="shield-checkmark-outline" size={15} color="primary" />
          </View>
        </View>
      </View>

      <View style={styles.row}>
        {agent.services.includes('pemandu') ? <Icon name="person-outline" size={16} color="textSecondary" /> : null}
        {agent.services.includes('transportasi') ? <Icon name="car-outline" size={16} color="textSecondary" /> : null}
        <AppText variant="bodySm" color="textSecondary" style={styles.flex}>
          {agent.vehicle}
        </AppText>
      </View>

      <View>
        <AppText variant="caption" color="muted">
          Mulai dari
        </AppText>
        <View style={styles.priceRow}>
          <AppText variant="h3" color="primaryDark">
            {formatRupiah(agent.priceGroup)}
          </AppText>
          <AppText variant="bodySm" color="muted">
            / grup
          </AppText>
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={() => onContact?.(agent)}
          style={({ pressed }) => [styles.btn, styles.btnGhost, pressed ? styles.pressed : null]}
          accessibilityRole="button"
          accessibilityLabel={`Hubungi ${agent.name}`}
          testID={`agent-${agent.id}-contact`}
        >
          <Icon name="chatbubble-outline" size={17} color="primaryDark" />
          <AppText variant="button" color="primaryDark">
            Hubungi
          </AppText>
        </Pressable>
        <Pressable
          onPress={() => onSelect?.(agent)}
          style={({ pressed }) => [styles.btn, styles.btnPrimary, pressed ? styles.pressed : null]}
          accessibilityRole="button"
          accessibilityState={{ selected }}
          accessibilityLabel={`Pilih ${agent.name}`}
          testID={`agent-${agent.id}-select`}
        >
          <Icon name="checkmark" size={17} color="white" />
          <AppText variant="button" color="white">
            {selected ? 'Terpilih' : 'Pilih'}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: 16, gap: 12, borderWidth: 1.5, borderColor: 'transparent', ...SHADOW.card },
  cardOn: { borderColor: COLORS.primary },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 3 },
  shrink: { flexShrink: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  priceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  actions: { flexDirection: 'row', gap: 10 },
  btn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14 },
  btnGhost: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.primaryTint },
  btnPrimary: { backgroundColor: COLORS.primary, ...SHADOW.card, shadowColor: COLORS.primary, shadowOpacity: 0.3 },
  pressed: { opacity: 0.85 },
});
