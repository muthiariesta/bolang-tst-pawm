import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { View, Animated, Pressable, AccessibilityInfo, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppText from '../components/AppText';
import Icon from '../components/Icon';
import { COLORS, PALETTE } from '../theme/colors';
import { RADIUS, SHADOW } from '../theme/spacing';

// Notifikasi singkat (toast) bergaya Bolang, pengganti ToastAndroid bawaan.
// Muncul di bawah layar (di atas tab bar), hilang sendiri setelah ±2,6 detik, bisa diketuk untuk menutup.
//   const toast = useToast();
//   toast.show({ message: 'Curug Dago ditambahkan ke rencana', detail: '3 tempat dipilih', tone: 'success' });
//   tone: 'success' (centang hijau) | 'remove' (tempat sampah) | 'info' | 'error'
const TONES = {
  success: { icon: 'checkmark-circle', color: PALETTE.green300 },
  remove: { icon: 'trash-outline', color: '#F7B4A6' },
  info: { icon: 'information-circle-outline', color: '#8DB6EE' },
  error: { icon: 'alert-circle-outline', color: '#F7B4A6' },
};
const DURATION = 2600;

// Pesan standar saat tempat ditambahkan/dihapus dari rencana
export function planToast(place, adding, total) {
  return adding
    ? { tone: 'success', message: `${place.name} ditambahkan ke rencana`, detail: `${total} tempat dipilih` }
    : { tone: 'remove', message: `${place.name} dihapus dari rencana`, detail: total > 0 ? `${total} tempat tersisa` : 'Rencana masih kosong' };
}

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState(null);
  const anim = useRef(new Animated.Value(0)).current;
  const timer = useRef(null);

  const hide = useCallback(() => {
    clearTimeout(timer.current);
    Animated.timing(anim, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => setToast(null));
  }, [anim]);

  const show = useCallback(
    (t) => {
      clearTimeout(timer.current);
      setToast({ ...t, id: Date.now() });
      anim.setValue(0);
      Animated.spring(anim, { toValue: 1, useNativeDriver: true, friction: 8, tension: 80 }).start();
      timer.current = setTimeout(hide, t.duration || DURATION);
      AccessibilityInfo.announceForAccessibility?.([t.message, t.detail].filter(Boolean).join('. '));
    },
    [anim, hide],
  );

  useEffect(() => () => clearTimeout(timer.current), []);
  const value = useMemo(() => ({ show, hide }), [show, hide]);
  const tone = TONES[toast?.tone] || TONES.success;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? (
        <View pointerEvents="box-none" style={[styles.layer, { bottom: insets.bottom + 92 }]}>
          <Animated.View
            style={[
              styles.toast,
              { opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }, { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] },
            ]}
          >
            <Pressable onPress={hide} style={styles.row} accessibilityRole="alert" testID="toast">
              <View style={styles.icon}>
                <Icon name={tone.icon} size={22} color={tone.color} />
              </View>
              <View style={styles.flex}>
                <AppText variant="label" color="white" numberOfLines={2}>
                  {toast.message}
                </AppText>
                {toast.detail ? (
                  <AppText variant="caption" color="white" style={styles.dim} numberOfLines={1}>
                    {toast.detail}
                  </AppText>
                ) : null}
              </View>
            </Pressable>
          </Animated.View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

// Tanpa provider (mis. di tes) → no-op agar komponen tetap bisa dirender
const NOOP = { show: () => {}, hide: () => {} };
export function useToast() {
  return useContext(ToastContext) || NOOP;
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: { width: '100%', maxWidth: 480, borderRadius: RADIUS.lg, backgroundColor: PALETTE.ink, ...SHADOW.float },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  icon: { width: 36, height: 36, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  dim: { opacity: 0.75 },
});
