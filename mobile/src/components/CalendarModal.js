import { useEffect, useMemo, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import AppModal from './AppModal';
import AppText from './AppText';
import Icon from './Icon';
import IconButton from './IconButton';
import { COLORS } from '../theme/colors';
import { RULES } from '../data/constants';
import { addDays, diffDays, formatDateWithYear } from '../utils/format';

// Pop-up kalender untuk tanggal mulai itinerary (gaya pop-up lain: AppModal).
// Satu bulan per halaman, geser bulan dengan ‹ ›. Tanggal lampau & > 1 tahun ke depan tidak bisa dipilih.
// Rentang perjalanan (tanggal mulai + jumlah hari) ikut disorot. Titik kecil = prakiraan cuaca tersedia.
//   <CalendarModal visible value="2026-12-20" days={2} today="2026-12-09" onApply={(iso) => ...} onClose={...} />
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const WEEK = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const pad = (n) => String(n).padStart(2, '0');
const isoOf = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;

// sel-sel kalender untuk bulan (y, m): null = kotak kosong sebelum tanggal 1 (minggu mulai Senin)
export function monthCells(y, m) {
  const first = new Date(Date.UTC(y, m, 1)).getUTCDay(); // 0 = Minggu
  const lead = (first + 6) % 7;
  const total = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return [...Array(lead).fill(null), ...Array.from({ length: total }, (_, i) => isoOf(y, m, i + 1))];
}

export default function CalendarModal({ visible, value, days = 1, today, onApply, onClose }) {
  const [draft, setDraft] = useState(value);
  const [cursor, setCursor] = useState(() => ({ y: Number(value.slice(0, 4)), m: Number(value.slice(5, 7)) - 1 }));

  useEffect(() => {
    if (visible) {
      setDraft(value);
      setCursor({ y: Number(value.slice(0, 4)), m: Number(value.slice(5, 7)) - 1 });
    }
  }, [visible, value]);

  const lastDay = addDays(today, RULES.maxStartDays);
  const forecastEnd = addDays(today, RULES.forecastDays);
  const tripEnd = addDays(draft, Math.max(1, days) - 1);
  const cells = useMemo(() => monthCells(cursor.y, cursor.m), [cursor]);

  const shift = (n) => setCursor(({ y, m }) => ({ y: y + Math.floor((m + n) / 12), m: (((m + n) % 12) + 12) % 12 }));
  const firstOfMonth = isoOf(cursor.y, cursor.m, 1);
  const canPrev = diffDays(today.slice(0, 8) + '01', firstOfMonth) > 0;
  const canNext = diffDays(firstOfMonth, lastDay.slice(0, 8) + '01') > 0;

  const beyondForecast = diffDays(today, draft) > RULES.forecastDays;

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      tone="primary"
      title="Kapan mulai jalan-jalan?"
      primary={{ title: 'Pilih tanggal', onPress: () => onApply(draft), testID: 'btn-date-apply' }}
      testID="calendar-modal"
    >
      <View style={styles.monthRow}>
        <IconButton name="chevron-back" tone="soft" size={36} onPress={() => shift(-1)} disabled={!canPrev} accessibilityLabel="Bulan sebelumnya" testID="cal-prev" />
        <AppText variant="title" style={styles.monthTitle} accessibilityRole="header">
          {`${MONTHS[cursor.m]} ${cursor.y}`}
        </AppText>
        <IconButton name="chevron-forward" tone="soft" size={36} onPress={() => shift(1)} disabled={!canNext} accessibilityLabel="Bulan berikutnya" testID="cal-next" />
      </View>

      <View style={styles.grid}>
        {WEEK.map((w) => (
          <View key={w} style={styles.cell}>
            <AppText variant="caption" color="muted">
              {w}
            </AppText>
          </View>
        ))}
        {cells.map((iso, i) => {
          if (!iso) return <View key={`e${i}`} style={styles.cell} />;
          const off = diffDays(today, iso);
          const disabled = off < 0 || diffDays(iso, lastDay) < 0;
          const selected = iso === draft;
          const inTrip = !selected && diffDays(draft, iso) > 0 && diffDays(iso, tripEnd) >= 0;
          const hasForecast = off >= 0 && off <= RULES.forecastDays;
          return (
            <View key={iso} style={styles.cell}>
              <Pressable
                onPress={() => setDraft(iso)}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled }}
                accessibilityLabel={`${formatDateWithYear(iso)}${hasForecast ? ', prakiraan cuaca tersedia' : ''}`}
                style={({ pressed }) => [styles.day, inTrip ? styles.dayTrip : null, selected ? styles.daySel : null, pressed ? styles.pressed : null]}
                testID={`cal-${iso}`}
              >
                <AppText variant="label" color={selected ? 'white' : disabled ? 'muted' : off === 0 ? 'primaryDark' : 'text'} style={disabled ? styles.dim : null}>
                  {Number(iso.slice(8))}
                </AppText>
                {hasForecast ? <View style={[styles.dot, { backgroundColor: selected ? COLORS.white : COLORS.info }]} /> : null}
              </Pressable>
            </View>
          );
        })}
      </View>

      <View style={styles.legend}>
        <View style={[styles.dot, { backgroundColor: COLORS.info }]} />
        <AppText variant="caption" color="textSecondary">
          {`Prakiraan cuaca tersedia hingga ${formatDateWithYear(forecastEnd).replace(/^\w+, /, '')}`}
        </AppText>
      </View>

      {beyondForecast ? (
        <View style={styles.note} testID="calendar-forecast-note">
          <Icon name="cloud-outline" size={18} color="info" />
          <AppText variant="bodySm" color="textSecondary" style={styles.flex}>
            {`Prakiraan cuaca hanya tersedia untuk ${RULES.forecastDays} hari ke depan. Cuaca & peringatan hujan untuk tanggal ini akan muncul otomatis mendekati hari keberangkatan.`}
          </AppText>
        </View>
      ) : null}
    </AppModal>
  );
}

const styles = StyleSheet.create({
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthTitle: { flex: 1, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', padding: 2 },
  day: { width: '100%', height: '100%', borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dayTrip: { backgroundColor: COLORS.primarySoft },
  daySel: { backgroundColor: COLORS.primary },
  pressed: { opacity: 0.7 },
  dim: { opacity: 0.45 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 2 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  note: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14, backgroundColor: COLORS.infoSoft },
  flex: { flex: 1 },
});
