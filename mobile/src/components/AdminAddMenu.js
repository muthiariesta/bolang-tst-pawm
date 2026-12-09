import { useEffect, useRef, useState } from 'react';
import { View, Pressable, Animated, BackHandler, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS, PALETTE } from '../theme/colors';
import { SHADOW } from '../theme/spacing';
import { MAX_WIDTH, MIN_TOUCH } from '../theme/layout';

// Figma 64 · Admin — Tombol +: pilih "Tempat baru" atau "Agen wisata".
// Lapisan ini digambar di bawah tab bar (lihat AppNavigator), jadi tab bar & tombol × tetap terlihat.
// Latar: gradasi hijau muda → biru muda yang hampir pekat (pengganti efek blur di Figma).
const OPTIONS = [
  { key: 'tempat', title: 'Tempat baru', text: 'Wisata atau kuliner baru', icon: 'location-outline', from: PALETTE.green100, fill: PALETTE.green100 },
  { key: 'agen', title: 'Agen wisata', text: 'Pemandu & transportasi', icon: 'briefcase-outline', from: PALETTE.rainBg, fill: PALETTE.rainBg },
];

function Gradient({ id, from, to, fromOpacity = 1, toOpacity = 1, width, height }) {
  if (!width) return null;
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={from} stopOpacity={fromOpacity} />
          <Stop offset="1" stopColor={to} stopOpacity={toOpacity} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} fill={`url(#${id})`} />
    </Svg>
  );
}

function Option({ option, onPress }) {
  const [card, setCard] = useState({ w: 0, h: 0 });
  const [art, setArt] = useState({ w: 0, h: 0 });
  return (
    <Pressable
      onPress={() => onPress(option.key)}
      onLayout={(e) => setCard({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={({ pressed }) => [styles.option, pressed ? styles.pressed : null]}
      accessibilityRole="button"
      accessibilityLabel={`${option.title}. ${option.text}`}
      testID={`admin-add-${option.key}`}
    >
      <View style={styles.optionBg} pointerEvents="none">
        <Gradient id={`opt-${option.key}`} from={COLORS.white} to={option.fill} width={card.w} height={card.h} />
      </View>
      <View style={styles.art} onLayout={(e) => setArt({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        <Gradient id={`art-${option.key}`} from={option.from} to={COLORS.white} toOpacity={0.4} width={art.w} height={art.h} />
        <View style={styles.artIcon}>
          <Icon name={option.icon} size={40} color="primaryDark" />
        </View>
      </View>
      <AppText variant="h3">{option.title}</AppText>
      <View style={styles.optionFoot}>
        <AppText variant="bodySm" color="textSecondary" style={styles.flex}>
          {option.text}
        </AppText>
        <View style={styles.go}>
          <Icon name="chevron-forward" size={18} color={PALETTE.ink} />
        </View>
      </View>
    </Pressable>
  );
}

export default function AdminAddMenu({ visible, onClose, onSelect }) {
  const anim = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const insets = useSafeAreaInsets();
  // tinggi tab bar (FabTabBar) + tombol × yang menonjol ke atas + jarak
  const bottom = 8 + MIN_TOUCH + 4 + Math.max(insets.bottom, 8) + 26 + 16;

  useEffect(() => {
    if (visible) setMounted(true);
    Animated.timing(anim, { toValue: visible ? 1 : 0, duration: 180, useNativeDriver: true }).start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
  }, [visible, anim]);

  // Tombol kembali Android menutup menu
  useEffect(() => {
    if (!visible) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  if (!mounted) return null;

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.root, { opacity: anim }]}
      pointerEvents={visible ? 'auto' : 'none'}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      testID="admin-add-menu"
    >
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Tutup pilihan tambah">
        <Gradient id="adminAddBg" from={PALETTE.green50} fromOpacity={0.94} to={PALETTE.rainBg} toOpacity={0.97} width={size.w} height={size.h} />
      </Pressable>
      <Animated.View style={[styles.sheet, { paddingBottom: bottom, transform: [{ translateY }] }]} pointerEvents="box-none">
        <AppText variant="display" accessibilityRole="header">
          Mau tambah apa?
        </AppText>
        <View style={styles.options}>
          {OPTIONS.map((o) => (
            <Option key={o.key} option={o} onPress={onSelect} />
          ))}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { justifyContent: 'flex-end' },
  sheet: { gap: 16, paddingHorizontal: 16, width: '100%', maxWidth: MAX_WIDTH.form, alignSelf: 'center' },
  options: { flexDirection: 'row', gap: 12 },
  option: { flex: 1, gap: 8, padding: 14, borderRadius: 24, borderWidth: 2, borderColor: COLORS.white, backgroundColor: COLORS.white, ...SHADOW.float },
  optionBg: { ...StyleSheet.absoluteFillObject, borderRadius: 22, overflow: 'hidden' },
  pressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },
  art: { height: 110, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  artIcon: { width: 76, height: 76, borderRadius: 24, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', ...SHADOW.card },
  optionFoot: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  flex: { flex: 1 },
  go: { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.sun, alignItems: 'center', justifyContent: 'center' },
});
