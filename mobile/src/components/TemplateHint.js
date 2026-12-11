import { View, Pressable, StyleSheet } from 'react-native';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS, PALETTE } from '../theme/colors';
import { RADIUS } from '../theme/spacing';

export default function TemplateHint({ onPress }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}
      accessibilityRole="button"
      accessibilityLabel="Bingung mau ke mana? Temukan rencana seru di Template"
      testID="template-hint"
    >
      <View style={styles.icon}>
        <Icon name="bulb-outline" size={20} color={PALETTE.warn} />
      </View>
      <View style={styles.flex}>
        <AppText variant="title" numberOfLines={1}>
          Bingung mau ke mana?
        </AppText>
        <AppText variant="bodySm" color={PALETTE.warn} numberOfLines={1}>
          Temukan rencana seru di Template
        </AppText>
      </View>
      <Icon name="chevron-forward" size={18} color={PALETTE.warn} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: RADIUS.md, backgroundColor: COLORS.warningSoft, borderWidth: 1, borderColor: '#F3D9A9' },
  pressed: { opacity: 0.85 },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 1 },
});
