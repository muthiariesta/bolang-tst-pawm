import { View, StyleSheet } from 'react-native';
import AgentAvatar from './AgentAvatar';
import AppText from './AppText';
import Badge from './Badge';
import CardActions from './CardActions';
import Icon from './Icon';
import { COLORS } from '../theme/colors';
import { RADIUS, SHADOW } from '../theme/spacing';
import { formatRupiah } from '../utils/format';
import { formatHours } from '../utils/agentOrder';

export default function AgentCard({ agent, estimate, amount, hours, amountLabel = 'Perkiraan untuk rencanamu', badge, highlighted = false, children, actions, testID }) {
  const total = amount ?? estimate?.total;
  const totalHours = hours ?? estimate?.billedHours;
  return (
    <View style={[styles.card, highlighted ? styles.cardOn : null]} testID={testID || `agent-${agent.id}`}>
      <View style={styles.head}>
        <AgentAvatar agent={agent} size={48} radius={16} />
        <View style={styles.flex}>
          <AppText variant="title" numberOfLines={1}>
            {agent.name}
          </AppText>
          <AppText variant="bodySm" color="textSecondary" numberOfLines={1}>
            {`${formatRupiah(agent.ratePerHour)}/jam, min. ${formatHours(agent.minHours)} jam`}
          </AppText>
        </View>
        {badge ? <Badge label={badge.label} tone={badge.tone} /> : null}
      </View>
      <View style={styles.row}>
        {agent.services.includes('pemandu') ? <Icon name="person-outline" size={16} color="textSecondary" /> : null}
        {agent.services.includes('transportasi') ? <Icon name="car-outline" size={16} color="textSecondary" /> : null}
        <AppText variant="bodySm" color="textSecondary" style={styles.flex} numberOfLines={1}>
          {agent.vehicle}
        </AppText>
      </View>
      {total != null ? (
        <View>
          <AppText variant="caption" color="muted">
            {amountLabel}
          </AppText>
          <View style={styles.priceRow}>
            <AppText variant="h3" color="primaryDark" testID={`${testID || `agent-${agent.id}`}-total`}>
              {formatRupiah(total)}
            </AppText>
            {totalHours ? (
              <AppText variant="bodySm" color="muted">
                {`/ ${formatHours(totalHours)} jam`}
              </AppText>
            ) : null}
          </View>
        </View>
      ) : null}
      {children}
      {actions?.length ? <CardActions actions={actions} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: 16, gap: 12, borderWidth: 1.5, borderColor: 'transparent', ...SHADOW.card },
  cardOn: { borderColor: COLORS.primary },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  priceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
});
