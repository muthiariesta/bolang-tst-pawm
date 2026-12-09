import { View, StyleSheet } from 'react-native';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS, getTone } from '../theme/colors';
import { RADIUS, SHADOW } from '../theme/spacing';

// Kartu "Tips kunjungan" di Detail Tempat: kepala dengan ikon lampu & jumlah tips,
// lalu tiap tip punya ikon berwarna sesuai isinya (jam, hari tutup, hujan, ...).
//   <TipsCard title="Tips kunjungan" items={[{ icon: 'time-outline', tone: 'amber', text: 'Buka mulai 08.00 ...' }, 'Teks biasa juga boleh']} />
export default function TipsCard({ title = 'Tips kunjungan', subtitle, icon = 'bulb-outline', items = [] }) {
  const tips = items.filter(Boolean).map((t) => (typeof t === 'string' ? { text: t } : t));
  if (!tips.length) return null;
  return (
    <View style={styles.card} testID="tips-card">
      {/* ikon besar samar sebagai hiasan di pojok kanan atas */}
      <View style={styles.deco} pointerEvents="none">
        <Icon name={icon} size={96} color="primaryTint" />
      </View>

      <View style={styles.head}>
        <View style={styles.headIcon}>
          <Icon name={icon} size={20} color="white" />
        </View>
        <View style={styles.flex}>
          <AppText variant="h3" color="primaryDeep">
            {title}
          </AppText>
        </View>
      </View>

      <View style={styles.list}>
        {tips.map((t, i) => {
          const tone = getTone(t.tone || 'green');
          return (
            <View key={`${i}-${t.text}`} style={[styles.item, i > 0 ? styles.itemLine : null]}>
              <View style={[styles.itemIcon, { backgroundColor: tone.bg }]}>
                <Icon name={t.icon || 'checkmark-circle-outline'} size={18} color={tone.fg} />
              </View>
              <AppText variant="bodySm" color="text" style={styles.flex}>
                {t.text}
              </AppText>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.primarySoft, borderRadius: RADIUS.lg, padding: 16, gap: 14, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.primaryTint },
  deco: { position: 'absolute', top: -14, right: -14, transform: [{ rotate: '15deg' }] },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  list: { backgroundColor: COLORS.card, borderRadius: RADIUS.md, paddingHorizontal: 12, ...SHADOW.card },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  itemLine: { borderTopWidth: 1, borderTopColor: COLORS.border },
  itemIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
});
