import { useEffect, useRef } from 'react';
import { View, ScrollView, KeyboardAvoidingView, Keyboard, TextInput, RefreshControl, StyleSheet } from 'react-native';
import { COLORS } from '../theme/colors';
import { MAX_WIDTH } from '../theme/layout';
import useResponsive from '../hooks/useResponsive';
import BottomBar from './BottomBar';

// Kerangka layar: header (lebar penuh) + konten (dibatasi maxWidth & dipusatkan) + footer tetap.
//   <Screen header={<HeaderBar .../>} footer={<Button .../>}> ...isi... </Screen>
// scroll={false} untuk layar yang memakai FlatList sendiri.
export default function Screen({
  header,
  footer,
  children,
  scroll = true,
  keyboard = false,
  maxWidth = MAX_WIDTH.form,
  gap = 16,
  padded = true,
  refreshing,
  onRefresh,
  backgroundColor = COLORS.background,
  contentStyle,
  scrollEnabled = true, // dimatikan sementara saat menyeret item (drag and drop)
}) {
  const { gutter } = useResponsive();
  const scrollRef = useRef(null);

  // Saat keyboard muncul, gulir supaya kolom yang sedang diketik tetap terlihat di atas keyboard
  useEffect(() => {
    if (!keyboard || !scroll) return undefined;
    let timer;
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const input = TextInput.State.currentlyFocusedInput?.();
        const sv = scrollRef.current;
        const content = sv?.getInnerViewRef?.();
        if (!input || !content) return;
        try {
          input.measureLayout(content, (_x, y) => sv.scrollTo({ y: Math.max(0, y - 120), animated: true }), () => {});
        } catch {
          // kolom bukan bagian dari ScrollView ini (mis. di dalam Modal)
        }
      }, 60);
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [keyboard, scroll]);

  const inner = [styles.inner, { maxWidth, gap, paddingHorizontal: padded ? gutter : 0 }, contentStyle];

  const body = scroll ? (
    <ScrollView
      ref={scrollRef}
      style={styles.flex}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      scrollEnabled={scrollEnabled}
      showsVerticalScrollIndicator={false}
      refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={COLORS.primary} colors={[COLORS.primary]} /> : undefined}
    >
      <View style={inner}>{children}</View>
    </ScrollView>
  ) : (
    <View style={[styles.flex, styles.center]}>
      <View style={[inner, styles.flex, styles.fullWidth]}>{children}</View>
    </View>
  );

  const content = (
    <View style={[styles.flex, { backgroundColor }]}>
      {header}
      {body}
      {footer ? <BottomBar maxWidth={maxWidth}>{footer}</BottomBar> : null}
    </View>
  );

  if (!keyboard) return content;
  // padding di iOS dan Android: dengan edge-to-edge, Android tidak lagi mengecilkan layar saat keyboard muncul
  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      {content}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center' },
  fullWidth: { width: '100%' },
  scrollContent: { alignItems: 'center', paddingTop: 4, paddingBottom: 28 },
  inner: { width: '100%' },
});
