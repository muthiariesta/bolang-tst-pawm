import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect, Path } from 'react-native-svg';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS, PALETTE } from '../theme/colors';
import { RADIUS } from '../theme/spacing';
import { formatTemp } from '../utils/format';
import { describeWeather } from '../utils/weather';

// Komponen Figma "Alert/RainRisk" (US-03): peringatan RAIN_RISK + akses ke usulan pengganti.
// Kartu bergradasi biru hujan: ikon awan besar, peluang hujan dengan bilah persentase,
// tempat outdoor yang terdampak, lalu tombol menuju usulan pengganti indoor.
// weather opsional (cuaca hari itu) → kondisi & suhu ikut tampil, jadi chip cuaca terpisah tidak diperlukan.
//   <RainAlert probability={75} weather={dayPlan.weather} placeName="Curug Dago" alternativesCount={3} onPress={...} />
const TOP = PALETTE.rain;
const BOTTOM = '#2A5CA8';

export default function RainAlert({ probability, weather, placeName, alternativesCount = 0, onPress }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const pct = Math.max(0, Math.min(100, Number(probability) || 0));
  const cta = alternativesCount ? `Lihat ${alternativesCount} usulan pengganti` : 'Lihat usulan pengganti';
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`Peringatan hujan ${pct} persen${placeName ? ` di ${placeName}` : ''}. ${cta}`}
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={({ pressed }) => [styles.box, pressed ? styles.pressed : null]}
      testID="rain-alert"
    >
      {box.w ? (
        <Svg width={box.w} height={box.h} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <LinearGradient id="rainAlert" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={TOP} />
              <Stop offset="1" stopColor={BOTTOM} />
            </LinearGradient>
          </Defs>
          <Rect width={box.w} height={box.h} rx={RADIUS.lg} fill="url(#rainAlert)" />
          {/* garis-garis hujan samar sebagai hiasan */}
          {[0.55, 0.68, 0.81, 0.94].map((x, i) => (
            <Path key={x} d={`M${box.w * x} ${10 + i * 6} l-10 22`} stroke="#FFFFFF" strokeOpacity={0.18} strokeWidth={3} strokeLinecap="round" />
          ))}
        </Svg>
      ) : null}

      <View style={styles.head}>
        <View style={styles.iconWrap}>
          <Icon name="rainy" size={26} color={COLORS.white} />
        </View>
        <View style={styles.flex}>
          <View style={styles.tag}>
            <Icon name="warning" size={12} color={PALETTE.ink} />
            <AppText variant="caption" color={PALETTE.ink}>
              Risiko Hujan
            </AppText>
          </View>
          <AppText variant="h3" color="white">
            {`Peluang hujan ${pct}%`}
          </AppText>
          {weather ? (
            <AppText variant="bodySm" color="white" style={styles.dim} testID="rain-alert-weather">
              {[describeWeather(weather).label, weather.temp_max != null ? `${formatTemp(weather.temp_min)}–${formatTemp(weather.temp_max)}` : null].filter(Boolean).join(' · ')}
            </AppText>
          ) : null}
        </View>
      </View>

      <View style={styles.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.barFill, { width: `${pct}%` }]} />
      </View>

      <AppText variant="bodySm" color="white" style={styles.dim}>
        {placeName ? `${placeName} berada di ruang terbuka (outdoor). ` : 'Hari ini ada tempat outdoor. '}
        Ada pilihan tempat indoor dalam radius 10 km sebagai pengganti.
      </AppText>

      {onPress ? (
        <View style={styles.cta}>
          <AppText variant="label" color={PALETTE.ink}>
            {cta}
          </AppText>
          <Icon name="arrow-forward" size={14} color={PALETTE.ink} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: RADIUS.lg, padding: 16, gap: 10, overflow: 'hidden', backgroundColor: TOP },
  pressed: { opacity: 0.92 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconWrap: { width: 48, height: 48, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 4 },
  tag: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: PALETTE.sun, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  bar: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: COLORS.white },
  dim: { opacity: 0.92 },
  cta: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: PALETTE.sun, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9, marginTop: 2 },
});
