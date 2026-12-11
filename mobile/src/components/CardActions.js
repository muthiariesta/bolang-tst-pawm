import { View, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS } from '../theme/colors';
import { SHADOW } from '../theme/spacing';

const TONES = {
  primary: { bg: COLORS.primary, fg: 'white', border: COLORS.primary },
  ghost: { bg: COLORS.card, fg: 'primaryDark', border: COLORS.primaryTint },
  danger: { bg: COLORS.card, fg: 'danger', border: '#F4C4BA' },
};

export default function CardActions({ actions = [], style }) {
  return (
    <View style={[styles.row, style]}>
      {actions.filter(Boolean).map((a) => {
        const t = TONES[a.tone || 'primary'] || TONES.primary;
        const inactive = a.disabled || a.loading;
        return (
          <Pressable
            key={a.title}
            onPress={a.onPress}
            disabled={inactive}
            style={({ pressed }) => [
              styles.btn,
              { backgroundColor: t.bg, borderColor: t.border },
              a.tone === 'primary' || !a.tone ? styles.shadow : null,
              pressed && !inactive ? styles.pressed : null,
              inactive ? styles.dim : null,
            ]}
            accessibilityRole="button"
            accessibilityLabel={a.accessibilityLabel || a.title}
            accessibilityState={{ disabled: inactive, busy: a.loading }}
            testID={a.testID}
          >
            {a.loading ? (
              <ActivityIndicator color={t.fg === 'white' ? COLORS.white : COLORS.primary} />
            ) : (
              <>
                {a.icon ? <Icon name={a.icon} size={17} color={t.fg} /> : null}
                <AppText variant="button" color={t.fg} numberOfLines={1}>
                  {a.title}
                </AppText>
              </>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  btn: { flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1 },
  shadow: { ...SHADOW.card, shadowColor: COLORS.primary, shadowOpacity: 0.3 },
  pressed: { opacity: 0.85 },
  dim: { opacity: 0.55 },
});
