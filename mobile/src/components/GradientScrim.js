import { useId } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import { COLORS } from '../theme/colors';

// Gradasi gelap transparan di atas foto agar teks putih tetap terbaca
// (dipakai Card/PlacePhoto dan HeroCard). Memakai react-native-svg, tanpa paket tambahan.
//   <GradientScrim from={0.15} to={0.75} />   // 0 = transparan, 1 = pekat
export default function GradientScrim({ from = 0, to = 0.7, start = 0.35, color = COLORS.scrim, style }) {
  const id = `scrim-${useId().replace(/:/g, '')}`;
  return (
    <Svg style={[StyleSheet.absoluteFill, style]} width="100%" height="100%" preserveAspectRatio="none" pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={from} />
          <Stop offset={String(start)} stopColor={color} stopOpacity={from} />
          <Stop offset="1" stopColor={color} stopOpacity={to} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}
