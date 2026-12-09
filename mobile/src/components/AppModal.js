import { useState } from 'react';
import { Modal, View, Pressable, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect, Path } from 'react-native-svg';
import AppText from './AppText';
import Button from './Button';
import Icon from './Icon';
import { COLORS, PALETTE } from '../theme/colors';
import { RADIUS, SHADOW } from '../theme/spacing';

// Figma 25 · "Modal · Detail acara": satu pola pop-up untuk seluruh aplikasi.
// Kartu di tengah layar, header bergradasi dengan tepi bawah bergelombang, tombol tutup (X),
// pil label, judul rata tengah, pil sorotan, poin berikon, lalu tombol aksi.
// Tutup lewat X, tombol kembali Android, atau ketuk area gelap.
//   <AppModal visible tone="acara" label="Acara budaya" labelIcon="calendar-outline" title="..."
//     highlight={{ strong: 'Hari ini', text: 'Terbuka untuk umum' }}
//     points={[{ icon: 'location-outline', text: 'Saung Angklung Udjo' }]}
//     primary={{ title: 'Lihat tempat', onPress }} onClose={...} />

// Warna per konteks: gradasi header (dari → ke) dan warna aksen (ikon, sorotan).
export const MODAL_TONES = {
  acara: { from: PALETTE.warnBg, to: PALETTE.green50, fg: PALETTE.warn, soft: PALETTE.warnBg },
  kisah: { from: PALETTE.purple50, to: PALETTE.green50, fg: PALETTE.purple600, soft: PALETTE.purple50 },
  kuliner: { from: PALETTE.green50, to: PALETTE.green100, fg: PALETTE.green600, soft: PALETTE.green50 },
  lokasi: { from: PALETTE.rainBg, to: PALETTE.green50, fg: PALETTE.rain, soft: PALETTE.rainBg },
  primary: { from: PALETTE.green50, to: PALETTE.rainBg, fg: PALETTE.green600, soft: PALETTE.green50 },
  danger: { from: '#FCEBE7', to: PALETTE.warnBg, fg: PALETTE.danger, soft: '#FCEBE7' }, // konfirmasi hapus
};

const WAVE = 'M0 18 C22 4 48 4 66 16 C84 4 112 2 132 14 C150 2 178 0 198 14 C218 2 246 2 264 14 C282 2 312 4 342 16 V34 H0 Z';

export function ModalPoint({ icon, iconSet, text, tone = 'acara', children }) {
  const t = MODAL_TONES[tone] || MODAL_TONES.acara;
  return (
    <View style={styles.point}>
      <View style={[styles.pointIcon, { backgroundColor: t.soft }]}>
        <Icon name={icon} set={iconSet} size={16} color={t.fg} />
      </View>
      {children || (
        <AppText variant="body" style={styles.flex}>
          {text}
        </AppText>
      )}
    </View>
  );
}

export default function AppModal({
  visible,
  onClose,
  tone = 'acara',
  label,
  labelIcon,
  title,
  highlight,
  meta = [],
  metaStacked = false, // true = tiap keterangan di baris sendiri, tanpa titik pemisah
  points = [],
  media,
  children,
  primary,
  secondary,
  closeLabel = 'Tutup',
  scroll = true,
  testID,
}) {
  const t = MODAL_TONES[tone] || MODAL_TONES.acara;
  const { width, height } = useWindowDimensions();
  const [head, setHead] = useState({ w: 0, h: 0 });
  const cardWidth = Math.min(width - 32, 420);

  const Body = scroll ? ScrollView : View;
  const maxCardHeight = height * 0.88;
  // maxHeight dipasang juga di ScrollView: tanpa ini isi panjang (mis. kisah) ikut terpotong dan tidak bisa di-scroll di Android
  const bodyProps = scroll
    ? { bounces: false, showsVerticalScrollIndicator: true, style: { maxHeight: maxCardHeight }, contentContainerStyle: styles.body, testID: testID ? `${testID}-scroll` : undefined }
    : { style: styles.body };

  return (
    <Modal visible={!!visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={closeLabel} />
        <View style={[styles.card, { width: cardWidth, maxHeight: maxCardHeight }]} testID={testID} accessibilityViewIsModal>
          <Body {...bodyProps}>
            <View style={styles.header} onLayout={(e) => setHead({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
              {head.w ? (
                <Svg width={head.w} height={head.h} style={StyleSheet.absoluteFill} pointerEvents="none">
                  <Defs>
                    <LinearGradient id="modalHead" x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0" stopColor={t.from} />
                      <Stop offset="1" stopColor={t.to} />
                    </LinearGradient>
                  </Defs>
                  <Rect x="0" y="0" width={head.w} height={head.h} fill="url(#modalHead)" />
                </Svg>
              ) : null}
              {head.w ? (
                <Svg width={head.w} height={34} viewBox="0 0 342 34" preserveAspectRatio="none" style={styles.wave} pointerEvents="none">
                  <Path d={WAVE} fill={COLORS.card} />
                </Svg>
              ) : null}

              {label ? (
                <View style={styles.tag}>
                  {labelIcon ? <Icon name={labelIcon} size={16} color={t.fg} /> : null}
                  <AppText variant="label" color={t.fg}>
                    {label}
                  </AppText>
                </View>
              ) : null}
              {title ? (
                <AppText variant="h1" align="center" style={styles.title} accessibilityRole="header">
                  {title}
                </AppText>
              ) : null}
              {highlight ? (
                // Pembungkus putih hanya bila ada teks pendamping; chip saja (mis. "Real-time") tampil tanpa latar putih
                <View style={highlight.text ? styles.highlight : styles.highlightBare}>
                  {highlight.strong ? (
                    <View style={[styles.highlightChip, { backgroundColor: t.fg }]}>
                      <AppText variant="title" color="white">
                        {highlight.strong}
                      </AppText>
                    </View>
                  ) : null}
                  {highlight.text ? (
                    <AppText variant="label" style={styles.highlightText} numberOfLines={1}>
                      {highlight.text}
                    </AppText>
                  ) : null}
                </View>
              ) : null}
              {/* meta = keterangan teks biasa (bukan tombol): ikon + teks tanpa latar, dipisah titik */}
              {meta.filter(Boolean).length ? (
                <View style={[styles.meta, metaStacked ? styles.metaStack : null]} testID="modal-meta">
                  {meta.filter(Boolean).map((m, i) => (
                    <View key={`${m.text}-${i}`} style={styles.metaItem}>
                      {i > 0 && !metaStacked ? <View style={styles.metaDot} /> : null}
                      <Icon name={m.icon} size={16} color={m.strong ? t.fg : 'textSecondary'} />
                      <AppText variant={m.strong ? 'title' : 'body'} color={m.strong ? t.fg : 'textSecondary'}>
                        {m.text}
                      </AppText>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>

            <View style={styles.content}>
              {media}
              {points.length ? (
                <View style={styles.points}>
                  {points.filter(Boolean).map((p, i) => (
                    <ModalPoint key={`${p.icon}-${i}`} tone={tone} {...p} />
                  ))}
                </View>
              ) : null}
              {children}
              {primary ? <Button {...primary} /> : null}
              {secondary ? <Button variant="ghost" {...secondary} /> : null}
            </View>
          </Body>

          <Pressable onPress={onClose} style={styles.close} hitSlop={8} accessibilityRole="button" accessibilityLabel={closeLabel} testID="modal-close">
            <Icon name="close" size={26} color="text" />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // warna gelap dipasang di root (lapisan terluar pop-up) supaya pasti menutupi seluruh layar
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.overlay },
  backdrop: { ...StyleSheet.absoluteFillObject },
  card: { backgroundColor: COLORS.card, borderRadius: RADIUS.xl, overflow: 'hidden', ...SHADOW.float },
  body: { flexGrow: 0 },
  header: { alignItems: 'center', gap: 14, paddingTop: 28, paddingBottom: 52, paddingHorizontal: 24 },
  wave: { position: 'absolute', left: 0, right: 0, bottom: -1 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.card, borderRadius: RADIUS.pill, paddingLeft: 12, paddingRight: 14, paddingVertical: 6 },
  title: { maxWidth: 320 },
  highlight: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(255,255,255,0.65)', borderRadius: RADIUS.pill, padding: 6, paddingRight: 14, maxWidth: '100%' },
  highlightBare: { flexDirection: 'row', alignItems: 'center' },
  highlightChip: { borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 4 },
  highlightText: { flexShrink: 1 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', rowGap: 6 },
  metaStack: { flexDirection: 'column', rowGap: 4 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: COLORS.muted, marginHorizontal: 8 },
  content: { gap: 16, paddingHorizontal: 24, paddingBottom: 24, paddingTop: 4 },
  points: { gap: 14 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pointIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  // tombol tutup tanpa bentuk di belakangnya, hanya ikon silang
  close: { position: 'absolute', top: 12, right: 12, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
