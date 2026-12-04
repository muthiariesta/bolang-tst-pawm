import { View, StyleSheet } from 'react-native';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS, getTone } from '../theme/colors';
import { formatMinutes } from '../utils/format';

const STATUS = {
  pas: { tone: 'green', icon: 'checkmark-circle-outline', text: 'Pas dengan batas jam per hari' },
  kurang: { tone: 'amber', icon: 'alert-circle-outline', text: 'Belum cukup mengisi batas jam' },
  lebih: { tone: 'purple', icon: 'information-circle-outline', text: 'Melebihi batas, sebagian tempat bisa tidak terjadwal' },
};

// Bilah perkiraan isi jadwal per hari dibanding batas jam per hari.
//   <FillMeter perDayMin={300} maxHours={6} status="kurang" />
export default function FillMeter({ perDayMin = 0, maxHours = 6, status = 'pas', style }) {
  const s = STATUS[status] || STATUS.pas;
  const t = getTone(s.tone);
  const ratio = Math.min(1, perDayMin / (maxHours * 60 || 1));

  return (
    <View style={[styles.box, { backgroundColor: t.bg }, style]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: maxHours * 60, now: Math.min(perDayMin, maxHours * 60) }}>
      <View style={styles.row}>
        <Icon name={s.icon} size={18} color={t.fg} />
        <AppText variant="label" color={t.fg} style={styles.flex}>
          {s.text}
        </AppText>
        <AppText variant="caption" color={t.fg}>
          {`±${formatMinutes(Math.max(perDayMin, 1))} / ${maxHours} jam`}
        </AppText>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.round(ratio * 100)}%`, backgroundColor: t.fg }]} />
      </View>
      <AppText variant="caption" color="textSecondary">
        Perkiraan per hari: lama kunjungan + perjalanan antar tempat.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 14, padding: 12, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  track: { height: 8, borderRadius: 4, backgroundColor: COLORS.card, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
});
