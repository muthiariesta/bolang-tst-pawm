import { useEffect, useRef, useState } from 'react';
import { Modal, View, FlatList, Image, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect, Path } from 'react-native-svg';
import AppText from './AppText';
import Button from './Button';
import Icon from './Icon';
import { MODAL_TONES } from './AppModal';
import useAutoAdvance from '../hooks/useAutoAdvance';
import { ILLUSTRATION } from '../data/placeImages';
import { COLORS } from '../theme/colors';
import { RADIUS, SHADOW } from '../theme/spacing';
import { eventDayLabel, eventSettingIcon, eventSettingLabel, eventUntilLabel, formatTime } from '../utils/events';
import { formatDateShort } from '../utils/format';

// Pop-up lonceng (Pengumuman): carousel kartu acara budaya, satu kartu per acara.
// Gaya kartu mengikuti modal Figma 25 (header gradasi + gelombang) dengan "tiket tanggal" besar
// seperti banner pengumuman. Geser ke samping untuk acara berikutnya; tutup lewat X atau tombol kembali.
// Gambar: API Kalender Budaya belum punya field gambar, jadi area gambar memakai ilustrasi.
// Bila nanti ada `image_url` / `photo.url` / `cover_url`, gambar itu otomatis dipakai.
// Kartu bergeser sendiri tiap 5 detik; berhenti sebentar selama pengguna menggeser.
//   <AnnouncementModal visible events={[...]} onClose={...} onOpenEvent={(e) => ...} />
const T = MODAL_TONES.acara;
const AUTO_MS = 5000;
const SLIDE_MS = 450; // perkiraan lama animasi geser sebelum lompat dari salinan ke kartu pertama
const WAVE = 'M0 18 C22 4 48 4 66 16 C84 4 112 2 132 14 C150 2 178 0 198 14 C218 2 246 2 264 14 C282 2 312 4 342 16 V34 H0 Z';

export function eventImageUri(e) {
  return e?.image_url || e?.photo?.url || e?.cover_url || null;
}

function dateTicket(e) {
  const start = e.start_date || e.date;
  const end = e.end_date || start;
  if (end && start && end > start) return { big: `${formatDateShort(start)} – ${formatDateShort(end)}`, small: 'berlangsung setiap hari' };
  return { big: formatDateShort(e.date || start), small: formatTime(e.time) ? `mulai pukul ${formatTime(e.time)}` : 'sepanjang hari' };
}

function Slide({ event, width, onOpen }) {
  const [head, setHead] = useState({ w: 0, h: 0 });
  const ticket = dateTicket(event);
  const until = eventUntilLabel(event);
  return (
    <View style={[styles.slide, { width }]} accessible={false}>
      <View style={styles.head} onLayout={(ev) => setHead({ w: ev.nativeEvent.layout.width, h: ev.nativeEvent.layout.height })}>
        {head.w ? (
          <Svg width={head.w} height={head.h} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <LinearGradient id="annHead" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={T.from} />
                <Stop offset="1" stopColor={T.to} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width={head.w} height={head.h} fill="url(#annHead)" />
          </Svg>
        ) : null}
        {head.w ? (
          <Svg width={head.w} height={34} viewBox="0 0 342 34" preserveAspectRatio="none" style={styles.wave} pointerEvents="none">
            <Path d={WAVE} fill={COLORS.card} />
          </Svg>
        ) : null}
        <View style={styles.tag}>
          <Icon name="megaphone-outline" size={16} color={T.fg} />
          <AppText variant="label" color={T.fg}>
            {eventDayLabel(event)}
          </AppText>
        </View>
        <AppText variant="h2" align="center" numberOfLines={3}>
          {event.title}
        </AppText>
        <View style={styles.ticket}>
          <AppText variant="h1" align="center" color={T.fg} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {ticket.big}
          </AppText>
          <AppText variant="bodySm" color="textSecondary" align="center">
            {ticket.small}
          </AppText>
        </View>
      </View>

      <View style={styles.foot}>
        {event.location_text ? (
          <View style={styles.row}>
            <Icon name="location-outline" size={16} color={T.fg} />
            <AppText variant="bodySm" color="textSecondary" numberOfLines={1} style={styles.flex}>
              {event.location_text}
            </AppText>
          </View>
        ) : null}
        {eventSettingLabel(event) ? (
          <View style={styles.row}>
            <Icon name={eventSettingIcon(event)} size={16} color={T.fg} />
            <AppText variant="bodySm" color="textSecondary" numberOfLines={1} style={styles.flex}>
              {eventSettingLabel(event)}
            </AppText>
          </View>
        ) : null}
        {until ? (
          <View style={styles.row}>
            <Icon name="time-outline" size={16} color={T.fg} />
            <AppText variant="bodySm" color="textSecondary" numberOfLines={1} style={styles.flex}>
              {until}
            </AppText>
          </View>
        ) : null}
        <Button title="Lihat detail" onPress={() => onOpen(event)} testID={`btn-ann-${event.id}`} />
      </View>
    </View>
  );
}

export default function AnnouncementModal({ visible, events = [], error, onClose, onOpenEvent }) {
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const listRef = useRef(null);
  const cardW = Math.min(screenW - 64, 340);
  const gap = 12;
  const side = (screenW - cardW) / 2;
  const step = cardW + gap;
  // Carousel berputar: salinan acara pertama di belakang; setelah berhenti di salinan → lompat ke acara pertama
  const loop = events.length > 1;
  const slides = loop ? [...events, { ...events[0], __clone: true }] : events;
  const pos = useRef(0); // kartu yang sedang tampil (termasuk salinan di paling belakang)
  // Setiap pop-up dibuka, mulai lagi dari kartu pertama
  useEffect(() => {
    if (visible) {
      pos.current = 0;
      setIndex(0);
    }
  }, [visible]);

  // Geser otomatis; dari kartu terakhir lanjut ke salinan kartu pertama lalu lompat ke yang asli
  const advance = () => {
    if (!listRef.current) return;
    const next = pos.current + 1;
    listRef.current.scrollToOffset({ offset: next * step, animated: true });
    if (next >= events.length) {
      pos.current = 0;
      setTimeout(() => listRef.current?.scrollToOffset({ offset: 0, animated: false }), SLIDE_MS);
    } else {
      pos.current = next;
    }
    setIndex(next % events.length);
  };
  const auto = useAutoAdvance(advance, { enabled: Boolean(visible) && loop, interval: AUTO_MS });

  const onMomentumScrollEnd = (ev) => {
    auto.resume();
    const i = Math.round(ev.nativeEvent.contentOffset.x / step);
    if (loop && i >= events.length) {
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
      pos.current = 0;
      setIndex(0);
    } else {
      pos.current = i;
      setIndex(i);
    }
  };

  return (
    <Modal visible={!!visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Tutup pengumuman" />

        <View style={[styles.top, { width: cardW }]}>
          <View style={styles.flex}>
            <AppText variant="h3" color="white">
              Pengumuman
            </AppText>
            <AppText variant="bodySm" color="white" style={styles.sub}>
              {events.length ? `${events.length} acara budaya dalam 3 hari ke depan` : 'Acara budaya di Bandung Raya'}
            </AppText>
          </View>
          <Pressable onPress={onClose} style={styles.close} hitSlop={8} accessibilityRole="button" accessibilityLabel="Tutup pengumuman" testID="ann-close">
            <Icon name="close" size={28} color="white" />
          </Pressable>
        </View>

        {events.length ? (
          <>
            <FlatList
              ref={listRef}
              data={slides}
              horizontal
              keyExtractor={(e, i) => (e.__clone ? 'loop-clone' : String(e.id ?? i))}
              showsHorizontalScrollIndicator={false}
              snapToInterval={step}
              decelerationRate="fast"
              disableIntervalMomentum
              contentContainerStyle={{ paddingHorizontal: side, gap }}
              style={[styles.carousel, { maxHeight: screenH * 0.74 }]}
              onMomentumScrollEnd={onMomentumScrollEnd}
              onScrollBeginDrag={auto.pause}
              onScrollEndDrag={auto.resume}
              renderItem={({ item }) => <Slide event={item} width={cardW} onOpen={onOpenEvent} />}
              testID="ann-carousel"
            />
            {events.length > 1 ? (
              <View style={styles.dots} accessibilityLabel={`Acara ${index + 1} dari ${events.length}`}>
                {events.map((e, i) => (
                  <View key={String(e.id ?? i)} style={[styles.dot, i === index ? styles.dotOn : null]} />
                ))}
              </View>
            ) : null}
          </>
        ) : (
          <View style={[styles.empty, { width: cardW }]}>
            <Image source={ILLUSTRATION} style={styles.emptyImg} resizeMode="contain" />
            <AppText variant="title" align="center">
              {error ? 'Kalender Budaya sedang tidak tersedia' : 'Belum ada acara dalam 3 hari ke depan'}
            </AppText>
            <AppText variant="bodySm" color="textSecondary" align="center">
              {error ? 'Coba buka lagi beberapa saat lagi. Katalog tempat tetap bisa dipakai.' : 'Pengumuman acara baru akan muncul di sini.'}
            </AppText>
            <Button title="Tutup" variant="outline" onPress={onClose} />
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // warna gelap dipasang di root (lapisan terluar pop-up) supaya pasti menutupi seluruh layar
  root: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 14, backgroundColor: COLORS.overlay },
  backdrop: { ...StyleSheet.absoluteFillObject },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sub: { opacity: 0.85 },
  flex: { flex: 1 },
  // tombol tutup tanpa bentuk di belakangnya, hanya ikon silang
  close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  carousel: { flexGrow: 0 },
  slide: { backgroundColor: COLORS.card, borderRadius: RADIUS.xl, overflow: 'hidden', ...SHADOW.float },
  head: { alignItems: 'center', gap: 12, paddingTop: 22, paddingBottom: 44, paddingHorizontal: 20 },
  wave: { position: 'absolute', left: 0, right: 0, bottom: -1 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.card, borderRadius: RADIUS.pill, paddingLeft: 12, paddingRight: 14, paddingVertical: 6 },
  ticket: { alignSelf: 'stretch', backgroundColor: COLORS.card, borderRadius: RADIUS.md, borderWidth: 2, borderColor: T.fg, paddingVertical: 10, paddingHorizontal: 14, gap: 2 },
  foot: { gap: 10, padding: 20, paddingTop: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.45)' },
  dotOn: { width: 20, backgroundColor: COLORS.white },
  empty: { backgroundColor: COLORS.card, borderRadius: RADIUS.xl, padding: 24, gap: 12, alignItems: 'stretch', ...SHADOW.float },
  emptyImg: { width: '100%', height: 120 },
});
