import { Pressable, StyleSheet } from 'react-native';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS } from '../theme/colors';
import { MIN_TOUCH } from '../theme/layout';

// Tombol bergaris putus-putus untuk menambah item (Figma Buat Itinerary: "Tambah dari Katalog Tempat").
//   <DashedButton icon="add" title="Tambah dari Katalog Tempat" onPress={...} />
export default function DashedButton({ title, icon = 'add', onPress, testID }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => [styles.btn, pressed ? styles.pressed : null]} testID={testID}>
      <Icon name={icon} size={20} color="primaryDark" />
      <AppText variant="label" color="primaryDark">
        {title}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: MIN_TOUCH + 4, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  pressed: { opacity: 0.75 },
});
