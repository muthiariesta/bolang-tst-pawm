import { memo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import AppText from './AppText';
import AgentAvatar from './AgentAvatar';
import Icon from './Icon';
import { COLORS } from '../theme/colors';
import { SHADOW } from '../theme/spacing';
import { formatRupiah } from '../utils/format';

function AgentRow({ agent, onPress }) {
  const hasGuide = agent.services?.includes('pemandu');
  const hasTransport = agent.services?.includes('transportasi');
  const price = `${formatRupiah(agent.ratePerHour || 0)}/jam`;
  return (
    <Pressable
      onPress={() => onPress?.(agent)}
      style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}
      accessibilityRole="button"
      accessibilityLabel={`${agent.name}, ${agent.vehicle}, ${price}, minimal ${agent.minHours} jam`}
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
            {`· ${price} · min. ${agent.minHours} jam`}
          </AppText>
        </View>
      </View>
      <Icon name="chevron-forward" size={18} color="muted" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20, backgroundColor: COLORS.card, ...SHADOW.card },
  pressed: { opacity: 0.85 },
  body: { flex: 1, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
});

export default memo(AgentRow);
