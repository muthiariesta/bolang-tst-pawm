import { useRef, useState } from 'react';
import { View, ScrollView, Image, Pressable, StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect, Path } from 'react-native-svg';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS, PALETTE } from '../theme/colors';
import { RADIUS, SHADOW } from '../theme/spacing';
import { eventImageUri } from './AnnouncementModal';
import useAutoAdvance from '../hooks/useAutoAdvance';
import { eventDayLabel, formatTime } from '../utils/events';

const THEMES = [
  { from: PALETTE.green500, to: PALETTE.green700, line: PALETTE.green300 },
  { from: PALETTE.purple500, to: PALETTE.purple600, line: PALETTE.purple300 },
  { from: PALETTE.rain, to: '#2A5CA8', line: '#8DB6EE' },
];
const HEIGHT = 156;
const AUTO_MS = 5000; // banner bergeser sendiri tiap 5 detik
const SLIDE_MS = 450; // perkiraan lama animasi geser sebelum lompat dari salinan ke slide pertama

function Slide({ event, index, width, onPress }) {
  const theme = THEMES[index % THEMES.length];
  const uri = eventImageUri(event);
  const time = formatTime(event.time);
  const meta = [eventDayLabel(event), time ? `pukul ${time}` : null].filter(Boolean).join(' · ');
  const id = `banner${index}`;
  return (
    <Pressable
      onPress={() => onPress?.(event)}
      accessibilityRole="button"
      accessibilityLabel={`Acara budaya: ${event.title}, ${meta}. Lihat detail`}
      testID={`banner-${event.id ?? index}`}
      style={({ pressed }) => [styles.slide, { width }, pressed ? styles.pressed : null]}
    >
      <Svg width={width} height={HEIGHT} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={theme.from} />
            <Stop offset="1" stopColor={theme.to} />
          </LinearGradient>
        </Defs>
        <Rect width={width} height={HEIGHT} fill={`url(#${id})`} />
        {/* garis gelombang dekoratif seperti kartu promo */}
        <Path d={`M-10 ${HEIGHT * 0.55} C ${width * 0.25} ${HEIGHT * 0.25}, ${width * 0.5} ${HEIGHT * 0.95}, ${width + 10} ${HEIGHT * 0.45}`} stroke={theme.line} strokeOpacity={0.35} strokeWidth={14} fill="none" />
        <Path d={`M-10 ${HEIGHT * 0.9} C ${width * 0.3} ${HEIGHT * 0.6}, ${width * 0.6} ${HEIGHT * 1.15}, ${width + 10} ${HEIGHT * 0.75}`} stroke={theme.line} strokeOpacity={0.2} strokeWidth={10} fill="none" />
      </Svg>

      <View style={styles.text}>
        <View style={styles.pill}>
          <Icon name="calendar-outline" size={12} color={COLORS.white} />
          <AppText variant="caption" color="white" numberOfLines={1}>
            Acara budaya
          </AppText>
        </View>
        <AppText variant="h3" color="white" numberOfLines={2}>
          {event.title}
        </AppText>
        <AppText variant="bodySm" color="white" numberOfLines={1} style={styles.meta}>
          {meta}
        </AppText>
        <View style={styles.cta}>
          <AppText variant="label" color={PALETTE.ink}>
            Lihat detail
          </AppText>
          <Icon name="arrow-forward" size={14} color={PALETTE.ink} />
        </View>
      </View>

      {uri ? (
        <View style={styles.art} pointerEvents="none">
          <Image source={{ uri }} style={styles.photo} resizeMode="cover" accessibilityIgnoresInvertColors />
        </View>
      ) : null}
    </Pressable>
  );
}

export default function EventBannerCarousel({ events = [], onPressEvent, style }) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const scrollRef = useRef(null);
  const pos = useRef(0); // halaman yang sedang tampil (termasuk salinan di paling belakang)
  const loop = events.length > 1;

  // Geser otomatis ke acara berikutnya; dari acara terakhir lanjut ke salinan acara pertama,
  // lalu lompat diam-diam ke acara pertama yang asli supaya terasa berputar terus.
  const advance = () => {
    if (!width || !scrollRef.current) return;
    const next = pos.current + 1;
    scrollRef.current.scrollTo({ x: next * width, animated: true });
    if (next >= events.length) {
      pos.current = 0;
      setTimeout(() => scrollRef.current?.scrollTo({ x: 0, animated: false }), SLIDE_MS);
    } else {
      pos.current = next;
    }
    setIndex(next % events.length);
  };
  const auto = useAutoAdvance(advance, { enabled: loop && width > 0, interval: AUTO_MS });

  if (!events.length) return null;

  // salinan slide pertama di paling belakang, supaya slide terakhir bisa digeser lagi
  const slides = loop ? [...events, events[0]] : events;

  // titik penanda ikut bergerak selama digeser (salinan dihitung sebagai slide pertama)
  const onScroll = (ev) => {
    if (!width) return;
    const i = Math.round(ev.nativeEvent.contentOffset.x / width) % events.length;
    if (i !== index) setIndex(i);
  };

  // setelah geseran berhenti di salinan → lompat diam-diam ke slide pertama yang asli
  const onMomentumScrollEnd = (ev) => {
    auto.resume();
    if (!loop || !width) return;
    const i = Math.round(ev.nativeEvent.contentOffset.x / width);
    pos.current = i >= events.length ? 0 : i;
    if (i === events.length) {
      scrollRef.current?.scrollTo({ x: 0, animated: false });
      setIndex(0);
    }
  };

  return (
    <View style={[styles.wrap, style]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} testID="event-banner">
      {width ? (
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          onMomentumScrollEnd={onMomentumScrollEnd}
          onScrollBeginDrag={auto.pause}
          onScrollEndDrag={auto.resume}
          scrollEventThrottle={32}
          style={styles.scroller}
        >
          {slides.map((e, i) => (
            <Slide
              key={i === events.length ? 'loop-clone' : e.id ?? `${e.title}-${i}`}
              event={e}
              index={i % events.length}
              width={width}
              onPress={onPressEvent}
            />
          ))}
        </ScrollView>
      ) : (
        <View style={{ height: HEIGHT }} />
      )}
      {loop ? (
        <View style={styles.dots} accessibilityLabel={`Acara ${index + 1} dari ${events.length}`}>
          {events.map((e, i) => (
            <View key={e.id ?? i} style={[styles.dot, i === index ? styles.dotOn : null]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  scroller: { borderRadius: RADIUS.lg },
  slide: { height: HEIGHT, borderRadius: RADIUS.lg, overflow: 'hidden', flexDirection: 'row', ...SHADOW.card },
  pressed: { opacity: 0.92 },
  text: { flex: 1, paddingLeft: 16, paddingVertical: 14, paddingRight: 4, gap: 4, justifyContent: 'center' },
  pill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  meta: { opacity: 0.9 },
  cta: { alignSelf: 'flex-start', marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: PALETTE.sun, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 },
  art: { width: '38%', alignItems: 'center', justifyContent: 'center', paddingRight: 10 },
  photo: { width: '100%', height: HEIGHT - 28, borderRadius: RADIUS.md },
  illus: { width: '100%', height: HEIGHT - 20 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.border },
  dotOn: { width: 18, backgroundColor: COLORS.primary },
});
