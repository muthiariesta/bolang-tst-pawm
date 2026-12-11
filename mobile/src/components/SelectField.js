import { View, Pressable, StyleSheet } from 'react-native';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS } from '../theme/colors';
import { RADIUS } from '../theme/spacing';

export default function SelectField({ label, value, placeholder = 'Pilih', onPress, error, hint, testID }) {
  const borderColor = error ? COLORS.danger : COLORS.border;
  return (
    <View style={styles.wrapper}>
      {label ? (
        <AppText variant="label" color="textSecondary">
          {label}
        </AppText>
      ) : null}
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        style={({ pressed }) => [styles.field, { borderColor }, pressed ? styles.pressed : null]}
        accessibilityRole={onPress ? 'button' : 'text'}
        accessibilityLabel={`${label || ''} ${value || placeholder}`}
        testID={testID}
      >
        <AppText variant="body" color={value ? 'text' : 'muted'} numberOfLines={1} style={styles.flex}>
          {value || placeholder}
        </AppText>
        {onPress ? <Icon name="chevron-down" size={18} color="muted" /> : null}
      </Pressable>
      {error ? (
        <AppText variant="caption" color="danger">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" color="muted">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 6 },
  field: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, borderWidth: 1, borderRadius: RADIUS.md, backgroundColor: COLORS.card },
  pressed: { opacity: 0.85 },
  flex: { flex: 1 },
});
