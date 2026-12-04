import { useState } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import AppText from '../components/AppText';
import BottomSheet from '../components/BottomSheet';
import Button from '../components/Button';
import InfoNote from '../components/InfoNote';
import MenuItem from '../components/MenuItem';
import { START_POINTS } from '../data/constants';
import { formatKm } from '../utils/format';
import { allStops, replacePlaceIds, stopName, stopPlaceId } from '../utils/itinerary';
import { ROUTES } from '../navigation/routes';

// Figma 13 · Usulan pengganti ruang tertutup (RAIN_RISK) — modal lembar bawah.
// params: { itinerary, warning: { place_id, alternatives: [{ place_id, name, distance_km }] } }
export default function UsulanPenggantiScreen({ navigation, route }) {
  const { itinerary, warning } = route.params;
  const alternatives = warning.alternatives || [];
  const [selected, setSelected] = useState(alternatives[0]?.place_id || null);
  const original = allStops(itinerary).find((s) => stopPlaceId(s) === warning.place_id);
  const originalName = original ? stopName(original) : warning.place_id;

  // Backend belum punya endpoint "ganti satu stop", jadi itinerary baru dibuat dengan
  // parameter yang sama dan tempat yang sudah diganti. Itinerary lama tetap tersimpan sebagai draft.
  const replace = () => {
    const fallbackStart = START_POINTS[0];
    const payload = {
      ...(itinerary.title ? { title: itinerary.title } : {}),
      place_ids: replacePlaceIds(itinerary, warning.place_id, selected),
      start_point: itinerary.start_point || { lat: fallbackStart.lat, lon: fallbackStart.lon },
      start_date: itinerary.start_date,
      days: itinerary.days,
      travel_mode: itinerary.travel_mode || 'driving',
      ...(itinerary.max_hours ? { max_hours: itinerary.max_hours } : {}),
    };
    navigation.replace(ROUTES.MENYUSUN, { payload, keepSelection: true, replacesId: itinerary.id });
  };

  return (
    <BottomSheet onClose={() => navigation.goBack()}>
      <View style={styles.head}>
        <AppText variant="h3">Usulan pengganti ruang tertutup</AppText>
        <AppText variant="bodySm" color="muted">{`Menggantikan ${originalName} · dalam radius 10 km`}</AppText>
      </View>
      <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
        {alternatives.length ? (
          alternatives.map((a) => (
            <MenuItem
              key={a.place_id}
              icon="business-outline"
              tone="purple"
              title={a.name}
              subtitle={`Ruang tertutup · ${formatKm(a.distance_km)}`}
              selected={selected === a.place_id}
              onPress={() => setSelected(a.place_id)}
              testID={`alt-${a.place_id}`}
            />
          ))
        ) : (
          <InfoNote tone="amber">Tidak ada tempat ruang tertutup di Katalog Tempat dalam radius 10 km.</InfoNote>
        )}
      </ScrollView>
      {alternatives.length ? (
        <AppText variant="caption" color="muted">
          Rencana baru dibuat dengan stop pengganti. Rencana lama tetap tersimpan sebagai draft.
        </AppText>
      ) : null}
      <Button title="Ganti stop" onPress={replace} disabled={!selected} testID="btn-ganti" />
      <Button title="Tetap pakai rencana awal" variant="ghost" onPress={() => navigation.goBack()} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  head: { gap: 4 },
  list: { flexGrow: 0, maxHeight: 320 },
  listContent: { gap: 10 },
});
