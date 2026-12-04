import { View, StyleSheet } from 'react-native';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS } from '../theme/colors';

// Kotak bergaris putus-putus berisi poin-poin (Figma Detail Tempat: "Tips kunjungan").
//   <TipsCard title="Tips kunjungan" icon="sunny-outline" items={['Datang pagi...', '...']} />
export default function TipsCard({ title, icon = 'sunny-outline', items = [] }) {
  if (!items.length) return null;
  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Icon name={icon} size={18} color="primaryDark" />
        <AppText variant="title">{title}</AppText>
      </View>
      {items.map((t) => (
        <View key={t} style={styles.item}>
          <View style={styles.bullet} />
          <AppText variant="bodySm" color="textSecondary" style={styles.flex}>
            {t}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10, padding: 16, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: COLORS.primaryLight, backgroundColor: COLORS.primarySoft },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  item: { flexDirection: 'row', gap: 10, paddingLeft: 4 },
  bullet: { width: 5, height: 5, borderRadius: 3, backgroundColor: COLORS.primary, marginTop: 7 },
  flex: { flex: 1 },
});
