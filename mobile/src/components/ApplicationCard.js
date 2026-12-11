import { memo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import AgentAvatar from './AgentAvatar';
import AppText from './AppText';
import Badge from './Badge';
import CardActions from './CardActions';
import Icon from './Icon';
import { COLORS } from '../theme/colors';
import { RADIUS, SHADOW } from '../theme/spacing';
import { formatWhatsapp } from '../data/agents';
import { formatRupiah } from '../utils/format';
import { APPLICATION_STATUS, formatHours } from '../utils/agentOrder';

function ApplicationCard({ application: app, onPress, onApprove, onReject, busy }) {
  const status = APPLICATION_STATUS[app.status] || APPLICATION_STATUS.menunggu;
  const applicant = app.applicant ? [app.applicant.name, app.applicant.email].filter(Boolean).join(', ') : null;
  return (
    <Pressable
      onPress={() => onPress?.(app)}
      style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}
      accessibilityRole="button"
      accessibilityLabel={`Pengajuan ${app.name}${applicant ? ` dari ${applicant}` : ''}`}
      testID={`application-${app.id}`}
    >
      <View style={styles.head}>
        <AgentAvatar agent={app} size={48} radius={16} />
        <View style={styles.flex}>
          <AppText variant="title" numberOfLines={1}>
            {app.name}
          </AppText>
          {applicant ? (
            <AppText variant="bodySm" color="textSecondary" numberOfLines={2}>
              {`Diajukan ${applicant}`}
            </AppText>
          ) : null}
        </View>
        <Badge label={status.label} tone={status.tone} />
      </View>
      <View style={styles.row}>
        {app.services.includes('pemandu') ? <Icon name="person-outline" size={16} color="textSecondary" /> : null}
        {app.services.includes('transportasi') ? <Icon name="car-outline" size={16} color="textSecondary" /> : null}
        <AppText variant="bodySm" color="textSecondary" style={styles.flex}>
          {[app.vehicle, app.whatsapp ? `WhatsApp ${formatWhatsapp(app.whatsapp)}` : null].filter(Boolean).join(', ')}
        </AppText>
      </View>
      <View>
        <AppText variant="caption" color="muted">
          Tarif
        </AppText>
        <View style={styles.priceRow}>
          <AppText variant="h3" color="primaryDark">
            {formatRupiah(app.ratePerHour)}
          </AppText>
          <AppText variant="bodySm" color="muted" style={styles.flex}>
            {`/ jam, minimal ${formatHours(app.minHours)} jam per hari`}
          </AppText>
        </View>
      </View>
      {app.status === 'menunggu' && (onApprove || onReject) ? (
        <CardActions
          actions={[
            { title: 'Tolak', tone: 'danger', onPress: () => onReject?.(app), disabled: Boolean(busy), testID: `application-${app.id}-reject` },
            { title: 'Setujui', icon: 'checkmark', onPress: () => onApprove?.(app), loading: busy === `${app.id}:approve`, disabled: Boolean(busy), testID: `application-${app.id}-approve` },
          ]}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: 16, gap: 12, borderWidth: 1.5, borderColor: COLORS.primary, ...SHADOW.card },
  pressed: { opacity: 0.92 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  priceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
});

export default memo(ApplicationCard);
