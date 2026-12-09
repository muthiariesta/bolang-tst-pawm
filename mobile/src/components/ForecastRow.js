import { View, StyleSheet } from 'react-native';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS, getTone } from '../theme/colors';
import { RULES } from '../data/constants';
import { formatTemp, relativeDayLabel, weatherIcon } from '../utils/format';

// Satu baris prakiraan harian (tab "Cuaca" di Detail Tempat & Detail Itinerary).
// warnOutdoor = tampilkan label RAIN_RISK bila peluang hujan ≥ ambang dan tempatnya ruang terbuka.
//   <ForecastRow weather={{ date, temp_min, temp_max, precipitation_probability }} label="Hari 1" warnOutdoor />
export default function ForecastRow({ weather, label, warnOutdoor = false }) {
  const prob = weather?.precipitation_probability;
  const risky = warnOutdoor && prob != null && prob >= RULES.rainThreshold;
  const t = getTone(prob == null ? 'neutral' : prob >= 40 ? 'blue' : 'green');
  const temps = weather?.temp_min != null ? `${formatTemp(weather.temp_min)} – ${formatTemp(weather.temp_max)}` : weather?.temp_max != null ? formatTemp(weather.temp_max) : '–';

  return (
    <View style={[styles.row, risky ? styles.risky : null]} accessibilityLabel={`${label || relativeDayLabel(weather?.date)}, ${temps}, peluang hujan ${prob ?? 'tidak diketahui'} persen`}>
      <View style={[styles.icon, { backgroundColor: t.bg }]}>
        <Icon name={weatherIcon(prob)} size={20} color={t.fg} />
      </View>
      <View style={styles.flex}>
        <AppText variant="title">{label || relativeDayLabel(weather?.date)}</AppText>
        <AppText variant="caption" color="muted">
          {[label ? relativeDayLabel(weather?.date) : null, temps].filter(Boolean).join(' · ')}
        </AppText>
      </View>
      <View style={styles.right}>
        <AppText variant="title" color={t.fg}>
          {prob != null ? `${prob}%` : '–'}
        </AppText>
        <AppText variant="caption" color={risky ? 'warning' : 'muted'}>
          {risky ? 'Risiko Hujan' : 'peluang hujan'}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  risky: { borderColor: COLORS.warning, backgroundColor: COLORS.warningSoft },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
  right: { alignItems: 'flex-end', gap: 2 },
});
