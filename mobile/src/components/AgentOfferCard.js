import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect, Path } from 'react-native-svg';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS, PALETTE } from '../theme/colors';
import { RADIUS, SHADOW } from '../theme/spacing';

// Komponen Figma "Card/Tawaran-Agen": banner tawaran agen wisata di Buat Itinerary, tepat sebelum "Susun rencana".
// Turunan banner acara budaya (EventBannerCarousel): gradasi hijau, gelombang, pil, tombol kuning.
//   <AgentOfferCard title="Butuh pemandu & transportasi?" text="3 agen mitra · mulai Rp175.000/orang" onPress={...} />
// onClear opsional → tombol × di kanan atas (mis. batalkan agen terpilih).
export default function AgentOfferCard({ tag = 'Tawaran agen', title, text, ctaLabel = 'Lihat tawaran', onPress, onClear, testID }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const { w, h } = size;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${tag}. ${title}. ${text || ''}. ${ctaLabel}`}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}
      testID={testID}
    >
      {w ? (
        <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <LinearGradient id="agentOffer" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#2E8B57" />
              <Stop offset="0.71" stopColor="#135E3E" />
            </LinearGradient>
          </Defs>
          <Rect width={w} height={h} fill="url(#agentOffer)" />
          {/* gelombang dekoratif seperti banner acara budaya */}
          <Path d={`M-10 ${h * 0.42} C ${w * 0.3} ${h * 0.22}, ${w * 0.6} ${h * 0.62}, ${w + 10} ${h * 0.36}`} stroke={PALETTE.green300} strokeOpacity={0.3} strokeWidth={12} fill="none" />
          <Path d={`M-10 ${h * 0.84} C ${w * 0.3} ${h * 0.66}, ${w * 0.62} ${h * 1.02}, ${w + 10} ${h * 0.74}`} stroke={PALETTE.green300} strokeOpacity={0.2} strokeWidth={10} fill="none" />
        </Svg>
      ) : null}

      <View style={styles.pill}>
        <Icon name="briefcase-outline" size={12} color={COLORS.white} />
        <AppText variant="caption" color="white" numberOfLines={1}>
          {tag}
        </AppText>
      </View>
      <AppText variant="h3" color="white" numberOfLines={2}>
        {title}
      </AppText>
      {text ? (
        <AppText variant="bodySm" color="white" numberOfLines={2}>
          {text}
        </AppText>
      ) : null}
      <View style={styles.cta}>
        <AppText variant="label" color={PALETTE.ink}>
          {ctaLabel}
        </AppText>
        <Icon name="arrow-forward" size={14} color={PALETTE.ink} />
      </View>

      {onClear ? (
        <Pressable onPress={onClear} hitSlop={10} style={styles.clear} accessibilityRole="button" accessibilityLabel="Batalkan agen" testID={testID ? `${testID}-clear` : undefined}>
          <Icon name="close" size={18} color={COLORS.white} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADIUS.lg, overflow: 'hidden', paddingHorizontal: 16, paddingVertical: 14, gap: 4, backgroundColor: '#135E3E', ...SHADOW.card },
  pressed: { opacity: 0.92 },
  pill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  cta: { alignSelf: 'flex-start', marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: PALETTE.sun, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 },
  clear: { position: 'absolute', top: 10, right: 10, width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
});
