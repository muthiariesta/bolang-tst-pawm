import { useEffect, useMemo, useState } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import AppText from '../components/AppText';
import BottomSheet from '../components/BottomSheet';
import Button from '../components/Button';
import InfoNote from '../components/InfoNote';
import MenuItem from '../components/MenuItem';
import StateView from '../components/StateView';
import useApi from '../hooks/useApi';
import { getFoodDetail, getNearbyFood, getPlaces } from '../services/ApiService';
import { RULES, START_POINTS } from '../data/constants';
import { formatKm } from '../utils/format';
import { haversineKm } from '../utils/geo';
import { mergeFood, normalizeClock } from '../utils/food';
import { weekdayIndex } from '../utils/mealPlacement';
import { allStops, indoorAlternatives, isMealStop, itineraryPlaceIds, itineraryPlaceNames, replacePlaceIds, stopName, stopPlaceId } from '../utils/itinerary';
import { ROUTES } from '../navigation/routes';

const FOOD_CANDIDATES = 8; // detail Xplore yang diambil (satu permintaan per kuliner)
const FOOD_LIMIT = 4;
const dot = (t) => (t ? t.replace(':', '.') : '');

function slotOf(itinerary, placeId) {
  for (const d of itinerary?.day_plans || []) {
    const stops = d.stops || [];
    const i = stops.findIndex((s) => stopPlaceId(s) === placeId);
    if (i >= 0) {
      const prev = stops.slice(0, i).reverse().find((s) => !isMealStop(s));
      return { date: d.date, prevId: prev ? stopPlaceId(prev) : null, stop: stops[i] };
    }
  }
  return { date: itinerary?.start_date, prevId: null, stop: null };
}

function openAt(food, date, time) {
  if (date && (food.closed_days || []).map(Number).includes(weekdayIndex(date))) return false;
  const close = normalizeClock(food.close_time);
  const open = normalizeClock(food.open_time);
  if (!time || !close || !open || close <= open) return true;
  return time < close;
}
export default function UsulanPenggantiScreen({ navigation, route }) {
  const { itinerary, warning } = route.params;
  const original = allStops(itinerary).find((s) => stopPlaceId(s) === warning.place_id);
  const originalName = original ? stopName(original) : warning.place_id;
  const { data: catalog, loading, error } = useApi(() => getPlaces(), []);

  const alternatives = useMemo(() => {
    const exclude = itineraryPlaceIds(itinerary);
    const excludeNames = itineraryPlaceNames(itinerary);
    if (catalog?.items) return indoorAlternatives(original?.place_snapshot, catalog.items, exclude, { maxKm: RULES.altRadiusKm, excludeNames });
    if (error) {
      return (warning.alternatives || []).filter(
        (a) => a.name && a.distance_km <= RULES.altRadiusKm && !exclude.includes(a.place_id) && !excludeNames.includes(a.name.trim().toLowerCase()),
      );
    }
    return [];
  }, [catalog, error, itinerary, original, warning]);

  const slot = useMemo(() => slotOf(itinerary, warning.place_id), [itinerary, warning.place_id]);
  const origin = original?.place_snapshot;
  const hasOrigin = origin?.lat != null && origin?.lon != null;
  const mealIds = (itinerary.meals || []).map((m) => String(m.xplore_id));
  const foodReq = useApi(async () => {
    if (!hasOrigin) return [];
    const near = await getNearbyFood(origin.lat, origin.lon, RULES.altRadiusKm * 1000, 20);
    const fresh = (near || []).filter((f) => f?.id != null && !mealIds.includes(String(f.id))).slice(0, FOOD_CANDIDATES);
    const full = await Promise.all(fresh.map((f) => getFoodDetail(f.id).then((d) => mergeFood(f, d)).catch(() => null)));
    return full
      .filter((f) => f && f.rain_friendly === true && openAt(f, slot.date, slot.stop?.start_time || slot.stop?.arrival_time))
      .map((f) => ({ ...f, distance_km: f.lat != null && f.lon != null ? haversineKm(origin, { lat: Number(f.lat), lon: Number(f.lon) }) : (f.distance_m || 0) / 1000 }))
      .sort((a, b) => a.distance_km - b.distance_km)
      .slice(0, FOOD_LIMIT);
  }, [warning.place_id]);
  const foodAlternatives = foodReq.data || [];
  const onlyPlace = replacePlaceIds(itinerary, warning.place_id, null).filter(Boolean).length === 0;

  // Pilihan: { kind: 'place' | 'food', id }
  const [selected, setSelected] = useState(null);
  useEffect(() => {
    const stillThere =
      selected && (selected.kind === 'place' ? alternatives.some((a) => a.place_id === selected.id) : foodAlternatives.some((f) => f.id === selected.id));
    if (stillThere) return;
    if (alternatives[0]) setSelected({ kind: 'place', id: alternatives[0].place_id });
    else if (foodAlternatives[0] && !onlyPlace) setSelected({ kind: 'food', id: foodAlternatives[0].id });
    else setSelected(null);
  }, [alternatives, foodAlternatives, selected, onlyPlace]);

  const replace = () => {
    const fallbackStart = START_POINTS[0];
    const food = selected?.kind === 'food' ? foodAlternatives.find((f) => f.id === selected.id) : null;
    const newPlaceId = selected?.kind === 'place' ? selected.id : null;
    const payload = {
      ...(itinerary.title ? { title: itinerary.title } : {}),
      place_ids: replacePlaceIds(itinerary, warning.place_id, newPlaceId).filter(Boolean),
      start_point: itinerary.start_point || { lat: fallbackStart.lat, lon: fallbackStart.lon },
      start_date: itinerary.start_date,
      days: itinerary.days,
      travel_mode: itinerary.travel_mode || 'driving',
      ...(itinerary.max_hours ? { max_hours: itinerary.max_hours } : {}),
    };
    const afterReplaced = newPlaceId || slot.prevId || undefined;
    const foods = (itinerary.meals || []).map((m) => ({
      xplore_id: m.xplore_id,
      date: m.date,
      after_place_id: m.after_place_id === warning.place_id ? afterReplaced : m.after_place_id,
      visit_min: m.visit_min,
    }));
    if (food) {
      const visit = Math.min(Math.max(Math.round(Number(food.avg_visit_minutes) || 60), 20), 240);
      foods.unshift(slot.prevId ? { xplore_id: food.id, date: slot.date || itinerary.start_date, after_place_id: slot.prevId, visit_min: visit } : { id: food.id, xplore_id: food.id });
    }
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
          <AppText variant="label" color="muted">
            Tempat ruang tertutup
          </AppText>
          {alternatives.length ? (
            alternatives.map((a) => (
              <MenuItem
                key={a.place_id}
                icon="business-outline"
                tone="purple"
                title={a.name}
                subtitle={`Ruang tertutup · ${formatKm(a.distance_km)}`}
                selected={selected?.kind === 'place' && selected.id === a.place_id}
                onPress={() => setSelected({ kind: 'place', id: a.place_id })}
                testID={`alt-${a.place_id}`}
              />
            ))
          ) : (
            <InfoNote tone="amber">{`Tidak ada tempat ruang tertutup di Katalog Tempat dalam radius ${RULES.altRadiusKm} km.`}</InfoNote>
          )}

          <AppText variant="label" color="muted">
            Kuliner nyaman saat hujan
          </AppText>
          {foodReq.loading ? (
            <InfoNote tone="neutral" icon="hourglass-outline">Mencari kuliner di sekitar...</InfoNote>
          ) : foodAlternatives.length ? (
            <>
              {foodAlternatives.map((f) => (
                <MenuItem
                  key={`food-${f.id}`}
                  icon="restaurant-outline"
                  tone="amber"
                  title={f.name}
                  subtitle={['Kuliner beratap', formatKm(f.distance_km), f.open_time && f.close_time ? `buka ${dot(normalizeClock(f.open_time))}–${dot(normalizeClock(f.close_time))}` : null].filter(Boolean).join(' · ')}
                  selected={selected?.kind === 'food' && selected.id === f.id}
                  onPress={() => !onlyPlace && setSelected({ kind: 'food', id: f.id })}
                  testID={`alt-food-${f.id}`}
                />
              ))}
              {onlyPlace ? <InfoNote tone="amber">Rencana ini hanya berisi satu tempat, jadi tidak bisa diganti dengan kuliner saja.</InfoNote> : null}
            </>
          ) : (
            <InfoNote tone="neutral" icon="restaurant-outline">{foodReq.error ? 'Kuliner Bandung Xplore sedang tidak tersedia.' : 'Belum ada kuliner beratap yang buka di sekitar tempat ini.'}</InfoNote>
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
  list: { flexGrow: 0, maxHeight: 380 },
  listContent: { gap: 10 },
});