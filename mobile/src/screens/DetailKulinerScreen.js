import { useMemo, useState } from 'react';
import { View, ScrollView, Linking, Image, Pressable, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppText from '../components/AppText';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Card from '../components/Card';
import GradientScrim from '../components/GradientScrim';
import Icon from '../components/Icon';
import IconButton from '../components/IconButton';
import InfoNote from '../components/InfoNote';
import ListRowCard from '../components/ListRowCard';
import InteractiveMap from '../components/InteractiveMap';
import StatTile from '../components/StatTile';
import UnderlineTabs from '../components/UnderlineTabs';
import useApi from '../hooks/useApi';
import useResponsive from '../hooks/useResponsive';
import { useLocation } from '../context/LocationContext';
import { usePlan } from '../context/PlanContext';
import { useToast, planToast } from '../context/ToastContext';
import { getPlaces } from '../services/ApiService';
import { getFoodImage, getFoodFallbackImage } from '../data/placeImages';
import { foodStatusLabel } from '../utils/explore';
import { formatDistance } from '../utils/format';
import { haversineKm } from '../utils/geo';
import { ROUTES } from '../navigation/routes';
import { COLORS, CONTEXT_TONE } from '../theme/colors';
import { RADIUS, SHADOW } from '../theme/spacing';
import { MAX_WIDTH } from '../theme/layout';

// Detail Kuliner: halaman penuh untuk kuliner dari Bandung Xplore, bentuknya sama dengan Detail Tempat.
//   Ringkasan : status buka, jarak dari posisimu, kisaran harga, info dari mitra, tempat wisata terdekat
//   Sekitar   : peta lokasi kuliner (dan posisimu bila izin lokasi aktif)
// Field opsional (address, area, description, signature_menu, peak_hint) tampil bila dikirim backend.
// Seperti Detail Tempat: tombol rute bulat di tepi lembar, dan tombol bawah "Tambah ke rencana"
// (tempat makan ikut ke itinerary) yang berubah jadi "Lihat rencana" setelah dipilih.
const TABS = [
  { key: 'ringkasan', label: 'Ringkasan' },
  { key: 'sekitar', label: 'Sekitar' },
];
const NEARBY_KM = 5;

export function priceLabel(level) {
  const n = Number(level);
  if (!n) return '–';
  return 'Rp'.repeat(Math.min(Math.max(n, 1), 4));
}

export default function DetailKulinerScreen({ navigation, route }) {
  const { food } = route.params;
  const insets = useSafeAreaInsets();
  const { width, gutter, isWide } = useResponsive();
  const location = useLocation();
  const plan = usePlan();
  const toast = useToast();
  const selected = plan.isFoodSelected(food.id);
  const addToPlan = () => {
    plan.toggleFood(food);
    toast.show(planToast(food, true, plan.count + 1));
  };
  const [tab, setTab] = useState('ringkasan');
  const [imgFailed, setImgFailed] = useState(false);
  const { data: catalog } = useApi(() => getPlaces(), []);

  const hasCoord = food.lat != null && food.lon != null;
  const point = hasCoord ? { lat: Number(food.lat), lon: Number(food.lon) } : null;
  const distanceM = hasCoord ? location.distanceTo(point) : food.distance_m;
  const status = foodStatusLabel(food);
  const heroHeight = Math.min(Math.max(width * (isWide ? 0.45 : 0.85), 280), 420);

  const nearbyPlaces = useMemo(() => {
    if (!point) return [];
    return (catalog?.items || [])
      .filter((p) => p.lat != null && p.lon != null)
      .map((p) => ({ place: p, km: haversineKm(point, p) }))
      .filter((x) => x.km <= NEARBY_KM)
      .sort((a, b) => a.km - b.km)
      .slice(0, 3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, food.lat, food.lon]);

  const openRoute = () =>
    Linking.openURL(hasCoord ? `https://www.google.com/maps/dir/?api=1&destination=${food.lat},${food.lon}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${food.name} Bandung`)}`);

  const ringkasan = (
    <>
      <View style={styles.statWide}>
        <StatTile icon="time-outline" tone={food.open_now === false ? 'red' : 'green'} value={status || 'Jam buka belum tersedia'} label="Status hari ini" />
      </View>
      <View style={styles.stats}>
        <StatTile icon="map-marker-distance" iconSet="mci" tone="blue" value={distanceM != null ? formatDistance(distanceM) : '–'} label={location.isLive ? 'Dari posisimu' : 'Dari Alun-Alun'}
          // belum memakai lokasi: ketuk untuk minta izin lokasi
          onPress={location.isLive ? undefined : () => location.ask('jarak')}
          accessibilityHint="Ketuk untuk memakai lokasimu"
          testID="stat-distance"
        />
        <StatTile icon="wallet-outline" tone="amber" value={priceLabel(food.price_level)} label="Kisaran harga" />
      </View>

      <AppText variant="h3">Tentang kuliner ini</AppText>
      <AppText variant="body" color="textSecondary">
        {food.description || `${food.name} adalah kuliner ${String(food.cuisine || 'khas').toLowerCase()} di Bandung Raya yang direkomendasikan Bandung Xplore.`}
      </AppText>

      {food.signature_menu?.length ? (
        <>
          <AppText variant="h3">Menu andalan</AppText>
          <View style={styles.chips}>
            {food.signature_menu.map((m) => (
              <Badge key={m} label={m} tone="green" icon="restaurant-outline" />
            ))}
          </View>
        </>
      ) : null}

      {food.peak_hint ? (
        <InfoNote tone="neutral" icon="people-outline">
          {food.peak_hint}
        </InfoNote>
      ) : null}

      {nearbyPlaces.length ? (
        <>
          <AppText variant="h3">Tempat wisata terdekat</AppText>
          <View style={styles.list}>
            {nearbyPlaces.map(({ place, km }) => (
              <ListRowCard
                key={place.id}
                place={place}
                title={place.name}
                meta={`${formatDistance(km * 1000)} dari ${food.name}`}
                metaIcon="location-outline"
                onPress={() => navigation.push(ROUTES.DETAIL_TEMPAT, { placeId: place.id, place })}
              />
            ))}
          </View>
        </>
      ) : null}

    </>
  );

  const sekitar = (
    <Card padding={0} style={styles.mapCard}>
      <InteractiveMap
        title={food.name}
        markers={point ? [{ ...point, color: COLORS.primary, pin: true }] : []}
        height={220}
        radius={0}
        accessibilityLabel={`Peta lokasi ${food.name}`}
      />
      <View style={styles.mapFooter}>
        <AppText variant="bodySm" color="textSecondary" style={styles.flex}>
          {food.address || food.area || (location.isLive ? 'Pin hijau = kuliner, titik biru = posisimu' : 'Lokasi kuliner di Bandung Raya')}
        </AppText>
        <Button title="Buka di Maps" size="sm" variant="outline" icon="map-outline" onPress={openRoute} />
      </View>
    </Card>
  );

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={{ height: heroHeight }}>
          <Image
            source={imgFailed ? getFoodFallbackImage(food) : getFoodImage(food)}
            onError={() => setImgFailed(true)}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
          <GradientScrim from={0.25} to={0.7} start={0.1} />
          <View style={[styles.heroText, { left: gutter, right: gutter + 70 }]}>
            <View style={styles.badges}>
              <Badge label="Kuliner" tone={CONTEXT_TONE.kuliner} icon="restaurant-outline" />
              {food.cuisine ? <Badge label={food.cuisine} tone="neutral" /> : null}
              {food.halal ? <Badge label="Halal" tone="green" /> : null}
            </View>
            <AppText variant="h1" color="white" style={styles.title}>
              {food.name}
            </AppText>
            <View style={styles.loc}>
              <Icon name="map-marker-outline" set="mci" size={16} color={COLORS.white} />
              <AppText variant="bodySm" color="white" numberOfLines={1} style={styles.flex}>
                {[food.area || 'Bandung Raya', distanceM != null ? `${formatDistance(distanceM)} dari ${location.originLabel}` : null].filter(Boolean).join(' · ')}
              </AppText>
            </View>
          </View>
        </View>

        <View style={[styles.sheet, { paddingHorizontal: gutter }]}>
          <Pressable onPress={openRoute} style={[styles.routeFab, { right: gutter }]} accessibilityRole="button" accessibilityLabel="Petunjuk rute ke tempat makan ini" testID="btn-food-route">
            <Icon name="navigate" size={24} color="accent" />
          </Pressable>
          <View style={styles.inner}>
            <UnderlineTabs items={TABS} value={tab} onChange={setTab} />
            {tab === 'ringkasan' ? ringkasan : sekitar}
          </View>
        </View>
      </ScrollView>

      <View style={[styles.topBar, { top: insets.top + 8, paddingHorizontal: gutter }]} pointerEvents="box-none">
        <IconButton name="chevron-back" onPress={() => navigation.goBack()} accessibilityLabel="Kembali" />
      </View>

      <View style={[styles.cta, { paddingBottom: insets.bottom + 14, paddingHorizontal: gutter }]}>
        <View style={styles.ctaInner}>
          <View style={styles.flex}>
            <AppText variant="caption" color="muted">
              {status ? 'Status' : 'Jarak'}
            </AppText>
            <AppText variant="h3" numberOfLines={1}>
              {status || (distanceM != null ? formatDistance(distanceM) : '–')}
            </AppText>
          </View>
          {selected ? (
            <Button title={`Lihat rencana (${plan.count})`} onPress={() => navigation.navigate(ROUTES.BUAT_ITINERARY)} style={styles.ctaBtn} />
          ) : (
            <Button title="Tambah ke rencana" onPress={addToPlan} style={styles.ctaBtn} testID="btn-food-add" />
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  scroll: { paddingBottom: 24 },
  heroText: { position: 'absolute', bottom: 48, gap: 8 },
  title: { fontSize: 30, lineHeight: 36 },
  badges: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  loc: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flex: { flex: 1 },
  routeFab: { position: 'absolute', top: -30, width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', zIndex: 2, ...SHADOW.float },
  sheet: { marginTop: -32, borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, backgroundColor: COLORS.background, paddingTop: 22, alignItems: 'center' },
  inner: { width: '100%', maxWidth: MAX_WIDTH.form, gap: 14 },
  statWide: { flexDirection: 'row' },
  stats: { flexDirection: 'row', gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  list: { gap: 10 },
  mapCard: { overflow: 'hidden' },
  mapFooter: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  topBar: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between' },
  cta: { backgroundColor: COLORS.card, paddingTop: 14, alignItems: 'center', ...SHADOW.nav },
  ctaInner: { width: '100%', maxWidth: MAX_WIDTH.form, flexDirection: 'row', alignItems: 'center', gap: 14 },
  ctaBtn: { flex: 1.6 },
});
