import { View, Pressable, StyleSheet } from 'react-native';
import AppText from './AppText';
import IconButton from './IconButton';
import Badge from './Badge';
import GradientScrim from './GradientScrim';
import PlaceImage from './PlaceImage';
import { COLORS } from '../theme/colors';

// Kartu foto lebar dengan judul di atas gradasi (Figma: Ringkasan rencana, rencana unggulan,
// sambutan Buat Itinerary). Badge kiri-atas & kanan-atas opsional, chip ringkas di bawah.
//   <HeroCard place={p} eyebrow="Rencana baru" title="Mau ke mana, Sari?" subtitle="..." chips={['2 hari']}
//             topLeft={{ label: 'Berangkat 6 hari lagi' }} topRight={{ label: 'Draft', tone: 'purple' }} />
// onDelete opsional → ikon tempat sampah putih di kanan-atas (setelah badge kanan).
export default function HeroCard({ place, eyebrow, title, subtitle, chips = [], topLeft, topRight, height = 124, onPress, onLongPress, onDelete, deleteTestID, accessibilityLabel }) {
  const Wrapper = onPress || onLongPress ? Pressable : View;
  return (
    <Wrapper
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel || [title, subtitle].filter(Boolean).join(', ')}
      style={[styles.card, { minHeight: height }]}
    >
      <PlaceImage place={place} radius={0} style={StyleSheet.absoluteFill} />
      <GradientScrim from={0.15} to={0.75} start={0.1} />

      {topLeft || topRight || onDelete ? (
        <View style={styles.top}>
          {topLeft ? <Badge label={topLeft.label} tone={topLeft.tone || 'green'} /> : <View />}
          <View style={styles.topRight}>
            {topRight ? <Badge label={topRight.label} tone={topRight.tone || 'purple'} /> : null}
            {onDelete ? (
              <IconButton name="trash-outline" tone="clear" color={COLORS.white} size={36} iconSize={20} onPress={onDelete} style={styles.trash} accessibilityLabel={`Hapus ${title}`} testID={deleteTestID} />
            ) : null}
          </View>
        </View>
      ) : null}

      <View style={styles.body}>
        {eyebrow ? (
          <AppText variant="caption" color="white" style={styles.soft}>
            {eyebrow}
          </AppText>
        ) : null}
        <AppText variant="h2" color="white" numberOfLines={2}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="bodySm" color="white" numberOfLines={2} style={styles.soft}>
            {subtitle}
          </AppText>
        ) : null}
        {chips.length ? (
          <View style={styles.chips}>
            {chips.filter(Boolean).map((c) => (
              <View key={c} style={styles.chip}>
                <AppText variant="caption" color="white">
                  {c}
                </AppText>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </Wrapper>
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', borderRadius: 22, overflow: 'hidden', backgroundColor: COLORS.primaryDeep, justifyContent: 'flex-end' },
  top: { position: 'absolute', top: 14, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 2 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  trash: { backgroundColor: COLORS.scrimSoft },
  body: { padding: 16, paddingTop: 44, gap: 4 },
  soft: { opacity: 0.9 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: COLORS.scrimSoft },
});
