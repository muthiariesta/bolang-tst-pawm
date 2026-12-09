import { useEffect, useMemo, useState } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import AppText from '../components/AppText';
import BottomSheet from '../components/BottomSheet';
import Button from '../components/Button';
import InfoNote from '../components/InfoNote';
import MenuItem from '../components/MenuItem';
import StateView from '../components/StateView';
import useApi from '../hooks/useApi';
import { getPlaces } from '../services/ApiService';
import { RULES, START_POINTS } from '../data/constants';
import { formatKm } from '../utils/format';
import { allStops, indoorAlternatives, itineraryPlaceIds, itineraryPlaceNames, replacePlaceIds, stopName, stopPlaceId } from '../utils/itinerary';
import { ROUTES } from '../navigation/routes';

// Figma 13 · Usulan pengganti ruang tertutup (Risiko Hujan) — modal lembar bawah.
// params: { itinerary, warning: { place_id, alternatives: [{ place_id, name, distance_km }] } }
// Usulan dihitung ulang dari Katalog Tempat terbaru (radius RULES.altRadiusKm dari tempat yang diganti),
// supaya tempat yang sudah dihapus atau tidak lengkap datanya tidak ikut diusulkan.
export default function UsulanPenggantiScreen({ navigation, route }) {
  const { itinerary, warning } = route.params;
  const original = allStops(itinerary).find((s) => stopPlaceId(s) === warning.place_id);
  const originalName = original ? stopName(original) : warning.place_id;
  const { data: catalog, loading, error } = useApi(() => getPlaces(), []);

  const alternatives = useMemo(() => {
    // tempat yang sudah ada di itinerary (terjadwal maupun tidak) tidak diusulkan lagi, dicek lewat ID & nama
    const exclude = itineraryPlaceIds(itinerary);
    const excludeNames = itineraryPlaceNames(itinerary);
    if (catalog?.items) return indoorAlternatives(original?.place_snapshot, catalog.items, exclude, { maxKm: RULES.altRadiusKm, excludeNames });
    // katalog gagal dimuat: pakai usulan dari server, tetap dibatasi radius & yang belum ada di itinerary
    if (error) {
      return (warning.alternatives || []).filter(
        (a) => a.name && a.distance_km <= RULES.altRadiusKm && !exclude.includes(a.place_id) && !excludeNames.includes(a.name.trim().toLowerCase()),
      );
    }
    return [];
  }, [catalog, error, itinerary, original, warning]);

  const [selected, setSelected] = useState(null);
  useEffect(() => {
    if (!alternatives.some((a) => a.place_id === selected)) setSelected(alternatives[0]?.place_id || null);
  }, [alternatives, selected]);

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
    // Stop kuliner Xplore ikut dipindahkan ke itinerary baru (tanggal & posisinya sama)
    const foods = (itinerary.meals || []).map((m) => ({
      xplore_id: m.xplore_id,
      date: m.date,
      after_place_id: m.after_place_id === warning.place_id ? selected : m.after_place_id,
      visit_min: m.visit_min,
    }));
    navigation.replace(ROUTES.MENYUSUN, { payload, keepSelection: true, replacesId: itinerary.id, foods });
  };

  return (
    <BottomSheet onClose={() => navigation.goBack()}>
      <View style={styles.head}>
        <AppText variant="h3">Usulan pengganti ruang tertutup</AppText>
        <AppText variant="bodySm" color="muted">{`Menggantikan ${originalName}`}</AppText>
      </View>
      {loading && !catalog ? (
        <StateView compact loading />
      ) : (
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
            <InfoNote tone="amber">{`Tidak ada tempat ruang tertutup di Katalog Tempat dalam radius ${RULES.altRadiusKm} km.`}</InfoNote>
          )}
        </ScrollView>
      )}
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
