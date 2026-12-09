import { useState } from 'react';
import { View, ScrollView, Pressable, StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect, Circle } from 'react-native-svg';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS, PALETTE } from '../theme/colors';
import { RADIUS, SHADOW } from '../theme/spacing';
import { FONTS } from '../theme/typography';
import { RULES } from '../data/constants';
import { formatDateLong, formatTemp, relativeDayLabel, dayNameShort } from '../utils/format';
import { describeWeather } from '../utils/weather';

// Kartu cuaca Detail Tempat (referensi Figma "weather design"):
// kartu utama bergradasi biru dengan suhu besar, kondisi, ikon besar, dan tiga statistik,
// lalu strip 7 hari yang bisa ditekan untuk melihat hari lain.
//   <WeatherHero days={[{ date, temp_min, temp_max, precipitation_probability, precipitation_mm, weather_code }]} placeName="Curug Dago" outdoor />
const SKY_TOP = PALETTE.rain; // color/semantic/rain
const SKY_BOTTOM = '#2A5CA8'; // turunan rain yang lebih gelap untuk gradasi

function Stat({ icon, value, label }) {
  return (
    <View style={styles.stat}>
      <Icon name={icon} size={18} color={COLORS.white} />
      <AppText variant="title" color="white">
        {value}
      </AppText>
      <AppText variant="caption" color="white" style={styles.dim}>
        {label}
      </AppText>
    </View>
  );
}

// labels opsional: label pil per hari (mis. ['Hari 1', 'Hari 2'] di Detail Itinerary); bawaan 'Hari ini', 'Sen', ...
// stripTitle opsional: judul strip hari (bawaan 'N hari ke depan').
// selected opsional: hari yang ditampilkan dikendalikan dari luar. showStrip={false} menyembunyikan strip hari.
export default function WeatherHero({ days = [], placeName, outdoor = false, labels, stripTitle, selected, showStrip = true }) {
  const [own, setSel] = useState(0);
  const sel = selected ?? own;
  const [box, setBox] = useState({ w: 0, h: 0 });
  const day = days[Math.min(sel, days.length - 1)];
  if (!day) return null;
  const cond = describeWeather(day);
  const prob = day.precipitation_probability;
  const risky = outdoor && prob != null && prob >= RULES.rainThreshold;
  const sunny = cond.icon === 'sunny' || cond.icon === 'partly-sunny';

  return (
    <View style={styles.wrap}>
      <View style={styles.hero} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} accessible accessibilityLabel={`${relativeDayLabel(day.date)}: ${cond.label}, ${formatTemp(day.temp_max)}, peluang hujan ${prob ?? 'tidak diketahui'} persen`}>
        {box.w ? (
          <Svg width={box.w} height={box.h} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <LinearGradient id="sky" x1="0" y1="0" x2="0.4" y2="1">
                <Stop offset="0" stopColor={SKY_TOP} />
                <Stop offset="1" stopColor={SKY_BOTTOM} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width={box.w} height={box.h} rx={RADIUS.xl} fill="url(#sky)" />
            <Circle cx={box.w - 40} cy={44} r={90} fill="#FFFFFF" opacity={0.07} />
          </Svg>
        ) : null}

        <View style={styles.top}>
          <View style={styles.place}>
            <Icon name="map-marker-outline" set="mci" size={16} color={COLORS.white} />
            <AppText variant="label" color="white" numberOfLines={1} style={styles.flex}>
              {placeName}
            </AppText>
          </View>
          <AppText variant="label" color="white" style={styles.dim}>
            {labels ? `${labels[sel]} · ${formatDateLong(day.date)}` : sel === 0 ? `Hari ini, ${formatDateLong(day.date).split(', ')[1]}` : formatDateLong(day.date)}
          </AppText>
        </View>

        <View style={styles.main}>
          <View style={styles.flex}>
            <AppText color="white" style={styles.temp}>
              {formatTemp(day.temp_max)}
            </AppText>
            <AppText variant="h3" color="white">
              {cond.label}
            </AppText>
            <AppText variant="bodySm" color="white" style={styles.dim}>
              {`Terendah ${formatTemp(day.temp_min)} · tertinggi ${formatTemp(day.temp_max)}`}
            </AppText>
          </View>
          <Icon name={cond.icon} size={96} color={sunny ? COLORS.sun : COLORS.white} />
        </View>

        <View style={styles.stats}>
          <Stat icon="umbrella-outline" value={prob != null ? `${prob}%` : '–'} label="Peluang hujan" />
          <View style={styles.sep} />
          <Stat icon="water-outline" value={day.precipitation_mm != null ? `${Math.round(day.precipitation_mm * 10) / 10} mm` : '–'} label="Curah hujan" />
          <View style={styles.sep} />
          <Stat icon="thermometer-outline" value={formatTemp(day.temp_min)} label="Suhu malam" />
        </View>

        {risky ? (
          <View style={styles.risk}>
            <Icon name="warning-outline" size={16} color={COLORS.warning} />
            <AppText variant="label" color="text" style={styles.flex}>
              {`Risiko Hujan: peluang hujan ≥ ${RULES.rainThreshold}%. Pertimbangkan tempat ruang tertutup.`}
            </AppText>
          </View>
        ) : null}
      </View>

      {showStrip ? (
        <>
          <View style={styles.stripHead}>
            <AppText variant="h3">{stripTitle || `${days.length} hari ke depan`}</AppText>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
            {days.map((d, i) => {
              const on = i === sel;
              const c = describeWeather(d);
              const rain = outdoor && d.precipitation_probability != null && d.precipitation_probability >= RULES.rainThreshold;
              return (
                <Pressable
                  key={d.date}
                  onPress={() => setSel(i)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${relativeDayLabel(d.date)}, ${c.label}, ${formatTemp(d.temp_max)}`}
                  style={[styles.pill, on ? styles.pillOn : null, rain && !on ? styles.pillRisk : null]}
                  testID={`weather-day-${i}`}
                >
                  <AppText variant="caption" color={on ? 'white' : 'textSecondary'}>
                    {labels ? labels[i] : i === 0 ? 'Hari ini' : dayNameShort(d.date)}
                  </AppText>
                  <Icon name={`${c.icon}-outline`} size={24} color={on ? COLORS.white : c.icon.includes('sunny') ? COLORS.sun : COLORS.info} />
                  <AppText variant="title" color={on ? 'white' : 'text'}>
                    {formatTemp(d.temp_max)}
                  </AppText>
                  <AppText variant="caption" color={on ? 'white' : rain ? 'warning' : 'muted'}>
                    {d.precipitation_probability != null ? `${d.precipitation_probability}%` : '–'}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  hero: { borderRadius: RADIUS.xl, padding: 18, gap: 14, overflow: 'hidden', ...SHADOW.card },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 },
  flex: { flex: 1 },
  dim: { opacity: 0.85 },
  main: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  temp: { fontFamily: FONTS.bold, fontSize: 64, lineHeight: 70, letterSpacing: -1.5 },
  stats: { flexDirection: 'row', alignItems: 'stretch', backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: RADIUS.md, paddingVertical: 12 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  sep: { width: 1, backgroundColor: 'rgba(255,255,255,0.25)' },
  risk: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.warningSoft, borderRadius: RADIUS.sm, padding: 10 },
  stripHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  strip: { gap: 8, paddingVertical: 2 },
  pill: { width: 68, alignItems: 'center', gap: 6, paddingVertical: 12, borderRadius: RADIUS.lg, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  pillOn: { backgroundColor: SKY_TOP, borderColor: SKY_TOP },
  pillRisk: { borderColor: COLORS.warning, backgroundColor: COLORS.warningSoft },
});
