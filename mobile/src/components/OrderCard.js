import { memo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import AppText from './AppText';
import Avatar from './Avatar';
import Badge from './Badge';
import CardActions from './CardActions';
import Icon from './Icon';
import { COLORS } from '../theme/colors';
import { RADIUS, SHADOW } from '../theme/spacing';
import { formatDateRange, formatRupiah } from '../utils/format';
import { formatHours, orderStatus, orderTitle, paymentLabel } from '../utils/agentOrder';

function OrderCard({ order, onPress, actions, highlighted = false }) {
  const status = orderStatus(order.status);
  const it = order.itinerary || {};
  const finalPrice = order.payment?.agreed_price;
  const done = order.status === 'selesai';
  const amount = finalPrice != null && order.status !== 'menunggu' ? finalPrice : order.estimate?.total;
  const amountLabel = done ? paymentLabel(order.payment?.status) : order.status === 'diterima' ? 'Harga disepakati' : 'Perkiraan';
  return (
    <Pressable
      onPress={() => onPress?.(order)}
      style={({ pressed }) => [styles.card, highlighted ? styles.cardOn : null, pressed && onPress ? styles.pressed : null]}
      accessibilityRole="button"
      accessibilityLabel={`Pesanan dari ${order.traveler?.name}, ${orderTitle(order)}, ${status.label}`}
      testID={`order-${order.id}`}
    >
      <View style={styles.head}>
        <Avatar name={order.traveler?.name} size={48} />
        <View style={styles.flex}>
          <AppText variant="title" numberOfLines={1}>
            {order.traveler?.name || 'Wisatawan'}
          </AppText>
          <AppText variant="bodySm" color="textSecondary" numberOfLines={2}>
            {orderTitle(order)}
          </AppText>
        </View>
        <Badge label={status.label} tone={status.tone} />
      </View>
      <View style={styles.meta}>
        <View style={styles.metaItem}>
          <Icon name="calendar-outline" size={16} color="textSecondary" />
          <AppText variant="bodySm" color="textSecondary">
            {formatDateRange(order.start_date || it.start_date, it.days || 1, { short: true }).replace('–', ' sampai ')}
          </AppText>
        </View>
        <View style={styles.metaItem}>
          <Icon name="people-outline" size={16} color="textSecondary" />
          <AppText variant="bodySm" color="textSecondary">{`${order.people || 1} orang`}</AppText>
        </View>
      </View>
      {order.status === 'ditolak' && order.reason ? (
        <AppText variant="bodySm" color="danger" numberOfLines={2}>
          {`Ditolak: ${order.reason}`}
        </AppText>
      ) : (
        <View>
          <AppText variant="caption" color="muted">
            {amountLabel}
          </AppText>
          <View style={styles.priceRow}>
            <AppText variant="h3" color="primaryDark">
              {formatRupiah(amount)}
            </AppText>
            {order.estimate?.hours ? (
              <AppText variant="bodySm" color="muted">
                {`/ ${formatHours(order.estimate.hours)} jam`}
              </AppText>
            ) : null}
          </View>
        </View>
      )}
      {actions?.length ? <CardActions actions={actions} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: 16, gap: 12, borderWidth: 1.5, borderColor: 'transparent', ...SHADOW.card },
  cardOn: { borderColor: COLORS.primary },
  pressed: { opacity: 0.9 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 3 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: 18 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  priceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
});

export default memo(OrderCard);
