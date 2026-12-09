import { memo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import AppText from './AppText';
import AgentAvatar from './AgentAvatar';
import Icon from './Icon';
import { COLORS } from '../theme/colors';
import { SHADOW } from '../theme/spacing';
import { formatRupiah } from '../utils/format';

// Komponen Figma "ListRow/Agen" (67 · Admin — Jelajahi, Tab Agen): inisial, nama,
// layanan (kendaraan · kapasitas), harga per grup, panah ke kanan.
function AgentRow({ agent, onPress }) {
  const hasGuide = agent.services?.includes('pemandu');
  const hasTransport = agent.services?.includes('transportasi');
  const services = [hasGuide ? 'Pemandu' : null, hasTransport ? 'Transportasi' : null].filter(Boolean).join(' & ') || 'Belum ada layanan';
  const vehicle = hasTransport && agent.vehicleType ? agent.vehicleType : null;
  const capacity = agent.groupSize ? `${agent.groupSize} orang` : null;
  const meta = [vehicle, capacity].filter(Boolean).join(' · ') || services;
  const price = `${formatRupiah(agent.priceGroup || 0)} / grup`;
  return (
    <Pressable
      onPress={() => onPress?.(agent)}
      style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}
      accessibilityRole="button"
      accessibilityLabel={`${agent.name}, ${services}, ${meta}, ${price}`}
      testID={`agent-row-${agent.id}`}
    >
      <AgentAvatar agent={agent} size={52} radius={18} />
      <View style={styles.body}>
        <AppText variant="title" numberOfLines={1}>
          {agent.name}
        </AppText>
        <View style={styles.row}>
          {hasGuide ? <Icon name="person-outline" size={14} color="textSecondary" /> : null}
          {hasTransport ? <Icon name="car-outline" size={14} color="textSecondary" /> : null}
          <AppText variant="bodySm" color="textSecondary" numberOfLines={1} style={styles.shrink}>
            {meta}
          </AppText>
        </View>
        <AppText variant="label" color="primaryDark" numberOfLines={1}>
          {price}
        </AppText>
      </View>
      <View style={styles.chev}>
        <Icon name="chevron-forward" size={18} color="primaryDark" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 20, backgroundColor: COLORS.card, ...SHADOW.card },
  pressed: { opacity: 0.85 },
  body: { flex: 1, gap: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  chev: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.primarySoft, alignItems: 'center', justifyContent: 'center' },
});

export default memo(AgentRow);
