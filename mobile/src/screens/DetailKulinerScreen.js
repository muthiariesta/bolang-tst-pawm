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
import IconBox from '../components/IconBox';
import IconButton from '../components/IconButton';
import ListRowCard from '../components/ListRowCard';
import InteractiveMap from '../components/InteractiveMap';
import StatTile from '../components/StatTile';
import UnderlineTabs from '../components/UnderlineTabs';
import useApi from '../hooks/useApi';
import useResponsive from '../hooks/useResponsive';
import { useLocation } from '../context/LocationContext';
import { usePlan } from '../context/PlanContext';
import { useToast, planToast } from '../context/ToastContext';
import { getFoodDetail, getPlaces } from '../services/ApiService';
import { getFoodImage, getFoodFallbackImage } from '../data/placeImages';
import { formatDistance } from '../utils/format';
import { aboutText, hoursSummary, mergeFood, priceLabel, priceRange, signatureMenu, statusBadges, ticketLabel, visitMinutes, visitTips } from '../utils/food';
import { haversineKm } from '../utils/geo';
import { ROUTES } from '../navigation/routes';
import { COLORS, CONTEXT_TONE } from '../theme/colors';
import { RADIUS, SHADOW } from '../theme/spacing';
import { MAX_WIDTH } from '../theme/layout';

const TABS = [
  { key: 'ringkasan', label: 'Ringkasan' },
  { key: 'peta', label: 'Peta' },
];
const NEARBY_KM = 5;
const FOOD_TYPE_LABEL = { makanan_berat: 'Makanan berat', jajanan: 'Jajanan', kafe: 'Kafe', oleh_oleh: 'Oleh-oleh', sentra_kuliner: 'Sentra kuliner' };

export { priceLabel }; // dipakai tes & layar lain

function TipRow({ tip, last }) {
  return (
    <View style={[styles.tip, last ? null : styles.tipDivider]}>
      <IconBox name={tip.icon} tone={tip.tone} size={34} iconSize={18} radius={17} />
      <AppText variant="bodySm" style={styles.flex}>
        {tip.text}
      </AppText>
    </View>
  );
}

export default function DetailKulinerScreen({ navigation, route }) {
  const { food: summary } = route.params;
  // Detail Bandung Xplore; bila gagal dimuat, layar tetap memakai ringkasan yang sudah ada
  const detail = useApi(() => getFoodDetail(summary.id), [summary.id]);
  const food = useMemo(() => mergeFood(summary, detail.data), [summary, detail.data]);
  const insets = useSafeAreaInsets();
  const { width, gutter, isWide } = useResponsive();
  const location = useLocation();
  const plan = usePlan();
  const toast = useToast();
  const selected = plan.isFoodSelected(summary.id);
  const addToPlan = () => {
    plan.toggleFood(summary);
    toast.show(planToast(summary, true, plan.count + 1));
  };
  const [tab, setTab] = useState('ringkasan');
  const [imgFailed, setImgFailed] = useState(false);
  const { data: catalog } = useApi(() => getPlaces(), []);

  const hasCoord = food.lat != null && food.lon != null;
  const point = hasCoord ? { lat: Number(food.lat), lon: Number(food.lon) } : null;
  const distanceM = hasCoord ? location.distanceTo(point) : food.distance_m;
  const hours = hoursSummary(food);
  const visit = visitMinutes(food);
  const ticket = ticketLabel(food);
  const tips = visitTips(food);
  const menu = signatureMenu(food);
  const about = aboutText(food);
  const badges = statusBadges(food);
  const cuisine = food.cuisine || FOOD_TYPE_LABEL[food.food_type] || null;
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
        <StatTile icon="time-outline" tone={hours.tone === 'red' ? 'red' : 'green'} value={hours.value} label={hours.label} testID="stat-hours" />
      </View>
      <View style={styles.stats}>
        <StatTile
          icon="map-marker-distance"
          iconSet="mci"
          tone="blue"
          value={distanceM != null ? formatDistance(distanceM) : '–'}
          label={location.isLive ? 'Dari posisimu' : 'Dari Alun-Alun'}
          // belum memakai lokasi: ketuk untuk minta izin lokasi
          onPress={location.isLive ? undefined : () => location.ask('jarak')}
          accessibilityHint="Ketuk untuk memakai lokasimu"
          testID="stat-distance"
        />
        <StatTile icon="cash-outline" tone="amber" value={priceLabel(food.price_level)} label={priceRange(food.price_level) || 'Tingkat harga'} testID="stat-price" />
      </View>
      {/* Figma: kotak Lama kunjungan (avg_visit_minutes) dan Tiket masuk (ticket_price, 0 = Gratis) */}
      {visit || ticket ? (
        <View style={styles.stats}>
          {visit ? <StatTile icon="hourglass-outline" tone="purple" value={`${visit} mnt`} label="Lama kunjungan" testID="stat-visit" /> : null}
          {ticket ? <StatTile icon="wallet-outline" tone="amber" value={ticket} label="Tiket masuk" testID="stat-ticket" /> : null}
        </View>
      ) : null}

      {tips.length ? (
        <View style={styles.tipsCard} testID="food-tips">
          <View style={styles.tipsHead}>
            <IconBox name="bulb-outline" tone="green" size={40} iconSize={22} radius={12} />
            <AppText variant="h3" color="primaryDark">
              Info sebelum datang
            </AppText>
          </View>
          <View style={styles.tipsList}>
            {tips.map((t, i) => (
              <TipRow key={t.key} tip={t} last={i === tips.length - 1} />
            ))}
          </View>
        </View>
      ) : null}

      {menu.length ? (
        <>
          <AppText variant="h3">Menu andalan</AppText>
          <View style={styles.chips}>
            {menu.map((m) => (
              <Badge key={m} label={m} tone="green" />
            ))}
          </View>
        </>
      ) : null}

      {/* Sama dengan "Tentang tempat" di Detail Tempat: description + alamat dari Bandung Xplore */}
      <AppText variant="h3">Tentang tempat</AppText>
      <AppText variant="body" color="textSecondary" testID="food-about">
        {about || (detail.loading ? 'Memuat deskripsi...' : 'Belum ada deskripsi untuk tempat ini.')}
      </AppText>

      {nearbyPlaces.length ? (
        <>
          <AppText variant="h3">Tempat wisata terdekat</AppText>
          <View style={styles.list}>
            {nearbyPlaces.map(({ place, km }) => (
              <ListRowCard
                key={place.id}
                place={place}
                title={place.name}
                meta={`${formatDistance(km * 1000)} dari tempat ini`}
                metaIcon="location-outline"
                onPress={() => navigation.push(ROUTES.DETAIL_TEMPAT, { placeId: place.id, place })}
              />
            ))}
          </View>
        </>
      ) : null}
    </>
  );

  const peta = (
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
              {cuisine ? <Badge label={cuisine} tone="neutral" /> : null}
              {badges.map((b) => (
                <Badge key={b.key} label={b.label} tone={b.tone} />
              ))}
            </View>
            <AppText variant="h1" color="white" style={styles.title}>
              {food.name}
            </AppText>
            <View style={styles.loc}>
              <Icon name="map-marker-outline" set="mci" size={16} color={COLORS.white} />
              <AppText variant="bodySm" color="white" numberOfLines={1} style={styles.flex}>
                {[food.address || food.area || 'Bandung Raya', distanceM != null ? `${formatDistance(distanceM)} dari ${location.originLabel}` : null].filter(Boolean).join(' · ')}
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
            {tab === 'ringkasan' ? ringkasan : peta}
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
              Hari ini
            </AppText>
            <AppText variant="h3" numberOfLines={1} testID="food-today">
              {hours.short}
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
  tipsCard: { backgroundColor: COLORS.primarySoft, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.primaryTint, padding: 14, gap: 12 },
  tipsHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tipsList: { backgroundColor: COLORS.card, borderRadius: RADIUS.md, paddingHorizontal: 12 },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  tipDivider: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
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