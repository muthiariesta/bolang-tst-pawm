import { useEffect, useRef, useState } from 'react';
import { View, ScrollView, Linking, FlatList, Image, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppText from '../components/AppText';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Card from '../components/Card';
import CategoryBadge from '../components/CategoryBadge';
import ContextCard from '../components/ContextCard';
import { EventDetailModal, StoryDetailModal } from '../components/CultureModals';
import EventBannerCarousel from '../components/EventBannerCarousel';
import EventCard from '../components/EventCard';
import GradientScrim from '../components/GradientScrim';
import HeaderBar from '../components/HeaderBar';
import Icon from '../components/Icon';
import IconButton from '../components/IconButton';
import InfoNote from '../components/InfoNote';
import InteractiveMap from '../components/InteractiveMap';
import PlaceImage from '../components/PlaceImage';
import StatTile from '../components/StatTile';
import StateView from '../components/StateView';
import TemplateCard from '../components/TemplateCard';
import TipsCard from '../components/TipsCard';
import UnderlineTabs from '../components/UnderlineTabs';
import WeatherHero from '../components/WeatherHero';
import FoodPhotoCard from '../components/FoodPhotoCard';
import SectionHeader from '../components/SectionHeader';
import useApi from '../hooks/useApi';
import useResponsive from '../hooks/useResponsive';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { useLocation } from '../context/LocationContext';
import { usePlan } from '../context/PlanContext';
import { useToast, planToast } from '../context/ToastContext';
import { deletePlace, getPlace, getPlaces, getTemplates, getEvents, getStories, getForecast, getNearbyFood } from '../services/ApiService';
import { DAY_KEYS, DAY_LABELS, RULES } from '../data/constants';
import { formatHours, normalizeOpeningHours, dayKeyOf } from '../utils/openingHours';
import { toISODate, addDays, formatDistance } from '../utils/format';
import { rankStoriesForPlace, findStoryPlace } from '../utils/stories';
import { ROUTES } from '../navigation/routes';
import { COLORS } from '../theme/colors';
import { RADIUS, SHADOW } from '../theme/spacing';
import { MAX_WIDTH } from '../theme/layout';

// Figma 18 · Detail Tempat — Foto Penuh
// Hero foto penuh (kembali, galeri, tombol rute), lembar dengan tab:
//   Ringkasan : statistik, pengumuman acara hari ini, tips, tentang, jam buka, kisah budaya, kalender acara, template
//   Cuaca     : kartu cuaca + strip 7 hari (backend /weather, referensi Figma "weather design")
//   Sekitar   : peta OSM dengan pin tempat + kartu foto kuliner terdekat dari Xplor Bandung → Detail Kuliner
// Pop-up kisah & acara memakai modal Figma 25 (CultureModals). Jarak diukur dari posisi pengguna.
const EVENT_RANGE_DAYS = 30;
const FORECAST_DAYS = 7;
const TABS = [
  { key: 'ringkasan', label: 'Ringkasan' },
  { key: 'cuaca', label: 'Cuaca' },
  { key: 'sekitar', label: 'Sekitar' },
];

// Tips dari data tempat (API boleh mengirim `tips: string[]`; bila tidak ada, disusun dari jam buka & jenis ruang).
// Tiap tip punya ikon & warna sesuai isinya untuk TipsCard.
export function buildTips(place, week) {
  if (Array.isArray(place.tips) && place.tips.length) return place.tips;
  const tips = [];
  const opens = Object.values(week).filter(Boolean).map((h) => h.open).sort()[0];
  const closedDays = DAY_KEYS.filter((k) => !week[k]).map((k) => DAY_LABELS[k]);
  if (opens) tips.push({ icon: 'alarm-outline', tone: 'amber', text: `Buka mulai ${opens}. Datang lebih awal agar tidak ramai${place.outdoor ? ' dan cuaca masih cerah' : ''}.` });
  if (closedDays.length && closedDays.length < 7) tips.push({ icon: 'calendar-clear-outline', tone: 'red', text: `Tutup setiap ${closedDays.join(', ')}.` });
  if (place.default_visit_min) tips.push({ icon: 'hourglass-outline', tone: 'purple', text: `Sediakan waktu sekitar ${place.default_visit_min} menit untuk berkeliling.` });
  if (place.outdoor) tips.push({ icon: 'rainy-outline', tone: 'blue', text: `Outdoor: Bolang memberi peringatan hujan bila peluangnya ${RULES.rainThreshold}% atau lebih. Bawa payung atau jas hujan.` });
  else tips.push({ icon: 'umbrella-outline', tone: 'green', text: 'Indoor, cocok sebagai pengganti saat hujan.' });
  return tips;
}

const FOOD_CARD = 240; // lebar kartu kuliner di tab Sekitar (kartu berikutnya mengintip)

export default function DetailTempatScreen({ navigation, route }) {
  const { placeId, place: initial } = route.params;
  const insets = useSafeAreaInsets();
  const { width, gutter, isWide } = useResponsive();
  const plan = usePlan();
  const toast = useToast();
  // tambah ke rencana + notifikasi bergaya Bolang
  const addToPlan = (p) => {
    plan.add(p);
    toast.show(planToast(p, true, plan.count + 1));
  };
  // tombol + di kartu kuliner sekitar: tempat makan ikut ke itinerary
  const toggleFood = (f) => {
    const adding = !plan.isFoodSelected(f.id);
    plan.toggleFood(f);
    toast.show(planToast(f, adding, plan.count + (adding ? 1 : -1)));
  };
  const location = useLocation();
  const { isAdmin, withAuth } = useAuth();
  const dialog = useDialog();
  // Khusus admin: hapus tempat dari Katalog Tempat (konfirmasi dulu)
  const confirmDeletePlace = () =>
    dialog.alert(
      'Hapus tempat ini?',
      `${place.name} akan dihapus dari Katalog Tempat dan dari template yang memuatnya. Itinerary yang sudah dibuat tetap bisa dibuka.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus tempat',
          style: 'destructive',
          onPress: async () => {
            try {
              await withAuth(deletePlace, place.id);
              plan.remove(place.id);
              toast.show({ tone: 'remove', message: 'Tempat dihapus', detail: place.name });
              navigation.goBack();
            } catch (e) {
              toast.show({ tone: 'error', message: 'Gagal menghapus tempat', detail: e.message });
            }
          },
        },
      ],
      { tone: 'danger', },
    );
  const [tab, setTab] = useState('ringkasan');
  const [modal, setModal] = useState(null); // { type: 'event' | 'story', item }
  const [photoIndex, setPhotoIndex] = useState(0);

  const { data: place, loading, error, reload, refetch: refetchPlace } = useApi(() => getPlace(placeId), [placeId], { initialData: initial || null });
  // Admin: setelah kembali dari Edit Tempat, data tempat diambil ulang (tanpa layar loading)
  const firstFocus = useRef(true);
  useEffect(() => {
    if (!isAdmin) return undefined;
    return navigation.addListener('focus', () => {
      if (firstFocus.current) firstFocus.current = false;
      else refetchPlace();
    });
  }, [isAdmin, navigation, refetchPlace]);
  const { data: templates } = useApi(() => getTemplates({ place_id: placeId }), [placeId]);
  // Katalog untuk mencari tempat terkait kisah (tombol "Lihat tempat" di pop-up kisah)
  const { data: catalog } = useApi(() => getPlaces(), []);
  const regionPrefix = String(place?.region_code || '').slice(0, 5);
  const todayIso = toISODate();
  const hasCoord = place?.lat != null && place?.lon != null;
  const events = useApi(
    () => (regionPrefix ? getEvents(regionPrefix, todayIso, addDays(todayIso, EVENT_RANGE_DAYS), placeId) : Promise.resolve([])),
    [regionPrefix, placeId, todayIso],
  );
  const stories = useApi(() => (regionPrefix ? getStories([regionPrefix], placeId) : Promise.resolve([])), [regionPrefix, placeId]);
  const forecast = useApi(() => (hasCoord ? getForecast(place.lat, place.lon, todayIso, addDays(todayIso, FORECAST_DAYS - 1)) : Promise.resolve([])), [hasCoord, place?.lat, place?.lon, todayIso]);
  const food = useApi(() => (hasCoord ? getNearbyFood(place.lat, place.lon) : Promise.resolve([])), [hasCoord, place?.lat, place?.lon]);

  if (!place) {
    return (
      <View style={styles.root}>
        <HeaderBar title="Detail Tempat" onBack={() => navigation.goBack()} />
        <StateView loading={loading} error={error} onRetry={reload} />
      </View>
    );
  }

  const week = normalizeOpeningHours(place.opening_hours);
  const todayKey = dayKeyOf(todayIso);
  const selected = plan.isSelected(place.id);
  const heroHeight = Math.min(Math.max(width * (isWide ? 0.5 : 0.95), 300), 460);
  const photos = Array.isArray(place.photos) ? place.photos.filter(Boolean) : [];
  const heroPlace = photos.length ? { ...place, image_url: photos[photoIndex] || photos[0] } : place;
  const distanceM = hasCoord ? location.distanceTo(place) : null;
  // Kisah budaya yang paling dekat dengan tempat ini didahulukan
  const storyList = rankStoriesForPlace(stories.data || [], place);
  const storyPlace = modal?.type === 'story' ? findStoryPlace(modal.item, catalog?.items || []) : null;

  // Acara di tempat ini didahulukan, lalu acara lain di wilayah yang sama
  const eventList = [...(events.data || [])].sort((a, b) => Number(b.place_id === place.id) - Number(a.place_id === place.id) || a.date.localeCompare(b.date));
  const todayEvents = eventList.filter((e) => e.date === todayIso);
  const showEvent = (e) => setModal({ type: 'event', item: e });
  const openMaps = () => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lon}`);
  const openRoute = () => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lon}`);

  const ringkasan = (
    <>
      {/* Jam buka di baris sendiri agar teks "08.00 – 17.00" tidak terpotong */}
      <View style={styles.stats}>
        <StatTile icon="time-outline" tone="green" value={formatHours(week[todayKey])} label={`Jam buka hari ini (${DAY_LABELS[todayKey]})`} />
      </View>
      <View style={styles.stats}>
        <StatTile icon="hourglass-outline" tone="purple" value={`${place.default_visit_min} mnt`} label="Lama bawaan" />
        <StatTile icon="map-marker-distance" iconSet="mci" tone="blue" value={distanceM != null ? formatDistance(distanceM) : '–'} label={location.isLive ? 'Dari posisimu' : 'Dari Alun-Alun'}
          // belum memakai lokasi: ketuk untuk minta izin lokasi
          onPress={location.isLive ? undefined : () => location.ask('jarak')}
          accessibilityHint="Ketuk untuk memakai lokasimu"
          testID="stat-distance"
        />
      </View>

      {/* Banner acara budaya hari ini (sama dengan Jelajahi); tidak tampil bila hari ini tidak ada acara */}
      <EventBannerCarousel events={todayEvents} onPressEvent={showEvent} />

      <TipsCard title="Tips kunjungan" items={buildTips(place, week)} />

      <AppText variant="h3">Tentang tempat</AppText>
      <AppText variant="body" color="textSecondary">
        {place.description || 'Belum ada deskripsi untuk tempat ini.'}
      </AppText>

      <AppText variant="h3">Jam buka minggu ini</AppText>
      <Card padding={14}>
        {DAY_KEYS.map((k) => (
          <View key={k} style={[styles.dayRow, k === todayKey ? styles.today : null]}>
            <AppText variant={k === todayKey ? 'title' : 'body'} color={k === todayKey ? 'primaryDark' : 'textSecondary'}>
              {DAY_LABELS[k]}
            </AppText>
            <AppText variant={k === todayKey ? 'title' : 'body'} color={week[k] ? (k === todayKey ? 'primaryDark' : 'text') : 'danger'}>
              {formatHours(week[k])}
            </AppText>
          </View>
        ))}
      </Card>

      <AppText variant="h3">Kisah budaya di sekitar tempat ini</AppText>
      {stories.loading ? (
        <InfoNote tone="neutral" icon="hourglass-outline">Memuat kisah...</InfoNote>
      ) : stories.error ? (
        <InfoNote tone="neutral" icon="cloud-offline-outline">Kisah budaya sedang tidak tersedia. Info tempat lainnya tetap bisa dipakai.</InfoNote>
      ) : storyList.length ? (
        <View style={styles.list}>
          {storyList.slice(0, 3).map((k) => (
            <ContextCard
              key={k.id}
              kind="kisah"
              title={k.title}
              source={k.distance_km != null ? `${formatDistance(k.distance_km * 1000)} dari tempat ini` : 'Kisah di wilayah yang sama'}
              onPress={() => setModal({ type: 'story', item: k })}
            />
          ))}
        </View>
      ) : (
        <InfoNote tone="neutral" icon="book-outline">Belum ada kisah untuk wilayah ini.</InfoNote>
      )}

      <AppText variant="h3">Kalender acara budaya</AppText>
      {events.loading ? (
        <InfoNote tone="neutral" icon="hourglass-outline">Memuat acara...</InfoNote>
      ) : events.error ? (
        <InfoNote tone="neutral" icon="cloud-offline-outline">Kalender Budaya sedang tidak tersedia. Info tempat lainnya tetap bisa dipakai.</InfoNote>
      ) : eventList.length ? (
        <View style={styles.list}>
          {eventList.slice(0, 5).map((e) => (
            <EventCard key={e.id} event={e} onPress={() => showEvent(e)} />
          ))}
        </View>
      ) : (
        <InfoNote tone="neutral" icon="calendar-outline">{`Belum ada acara di wilayah ini dalam ${EVENT_RANGE_DAYS} hari ke depan.`}</InfoNote>
      )}

      {templates?.length ? (
        <>
          <AppText variant="h3">Template yang melewati tempat ini</AppText>
          <FlatList
            horizontal
            data={templates}
            keyExtractor={(t) => t.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tplList}
            style={{ marginHorizontal: -gutter }}
            renderItem={({ item }) => (
              <TemplateCard
                template={item}
                coverPlace={place}
                width={210}
                onPress={() => navigation.navigate(ROUTES.BUAT_ITINERARY, { prefill: { place_ids: item.place_ids, days: item.days, title: item.title } })}
              />
            )}
            ListHeaderComponent={<View style={{ width: gutter - 12 }} />}
            ListFooterComponent={<View style={{ width: gutter - 12 }} />}
          />
        </>
      ) : null}
    </>
  );

  const cuaca = (
    <>
      {forecast.loading ? (
        <InfoNote tone="neutral" icon="hourglass-outline">Memuat prakiraan...</InfoNote>
      ) : forecast.error || !forecast.data?.length ? (
        <InfoNote tone="neutral" icon="cloud-offline-outline">Prakiraan cuaca belum tersedia.</InfoNote>
      ) : (
        <WeatherHero days={forecast.data.slice(0, FORECAST_DAYS)} placeName={place.name} outdoor={place.outdoor} />
      )}
    </>
  );

  const sekitar = (
    <>
      <Card padding={0} style={styles.mapCard}>
        <InteractiveMap
          title={place.name}
          markers={[{ lat: place.lat, lon: place.lon, color: COLORS.primary, pin: true }]}
          height={220}
          radius={0}
          accessibilityLabel={`Peta lokasi ${place.name}`}
        />
        <View style={styles.mapFooter}>
          <AppText variant="bodySm" color="textSecondary" style={styles.flex}>
            {place.region_name ? `${place.region_name} · kode ${place.region_code}` : `Kode wilayah ${place.region_code}`}
          </AppText>
          <Button title="Buka di Maps" size="sm" variant="outline" icon="map-outline" onPress={openMaps} />
        </View>
      </Card>
      {/* Kuliner sekitar: kartu foto yang sama dengan Jelajahi, digeser ke samping */}
      <SectionHeader title="Kuliner di sekitar tempat ini" meta="" />
      {food.loading ? (
        <ActivityIndicator color={COLORS.primary} />
      ) : food.error ? (
        <AppText variant="bodySm" color="textSecondary">
          Xplor Bandung sedang tidak tersedia. Katalog Tempat tetap bisa dipakai.
        </AppText>
      ) : (food.data || []).length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gutter }} contentContainerStyle={[styles.foodRail, { paddingHorizontal: gutter }]} snapToInterval={FOOD_CARD + 12} decelerationRate="fast" testID="food-rail">
          {food.data.map((f) => (
            <View key={f.id ?? f.name} style={{ width: FOOD_CARD }}>
              <FoodPhotoCard food={f} height={190} onPress={() => navigation.navigate(ROUTES.DETAIL_KULINER, { food: f })} selected={plan.isFoodSelected(f.id)} onToggleSelect={toggleFood} />
            </View>
          ))}
        </ScrollView>
      ) : (
        <AppText variant="bodySm" color="textSecondary">
          Belum ada data kuliner di sekitar sini.
        </AppText>
      )}
    </>
  );

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={{ height: heroHeight }}>
          <PlaceImage place={heroPlace} radius={0} style={StyleSheet.absoluteFill} />
          <GradientScrim from={0.25} to={0.7} start={0.1} />
          <View style={[styles.heroText, { left: gutter, right: gutter + 70 }]}>
            <View style={styles.badges}>
              <CategoryBadge category={place.category} />
              {place.outdoor ? <Badge label="Ruang terbuka" tone="green" /> : <Badge label="Ruang tertutup" tone="neutral" />}
            </View>
            <AppText variant="h1" color="white" style={styles.title}>
              {place.name}
            </AppText>
            <View style={styles.loc}>
              <Icon name="map-marker-outline" set="mci" size={18} color={COLORS.white} />
              <AppText variant="bodySm" color="white" numberOfLines={1} style={styles.flex}>
                {place.region_name || `Kode wilayah ${place.region_code}`}
              </AppText>
            </View>
          </View>
          {photos.length > 1 ? (
            <View style={[styles.gallery, { top: insets.top + 64, right: gutter }]}>
              {photos.slice(0, 3).map((uri, i) => (
                <Pressable key={uri} onPress={() => setPhotoIndex(i)} accessibilityRole="button" accessibilityLabel={`Foto ${i + 1}`} style={[styles.thumb, i === photoIndex ? styles.thumbActive : null]}>
                  <Image source={{ uri }} style={styles.thumbImg} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <View style={[styles.sheet, { paddingHorizontal: gutter }]}>
          {hasCoord ? (
            <Pressable onPress={openRoute} style={[styles.routeFab, { right: gutter }]} accessibilityRole="button" accessibilityLabel="Petunjuk rute ke tempat ini">
              <Icon name="navigate" size={24} color="accent" />
            </Pressable>
          ) : null}
          <View style={styles.inner}>
            <UnderlineTabs items={TABS} value={tab} onChange={setTab} />
            {tab === 'ringkasan' ? ringkasan : tab === 'cuaca' ? cuaca : sekitar}
          </View>
        </View>
      </ScrollView>

      <View style={[styles.topBar, { top: insets.top + 8, paddingHorizontal: gutter }]} pointerEvents="box-none">
        <IconButton name="chevron-back" onPress={() => navigation.goBack()} accessibilityLabel="Kembali" />
        {/* Khusus admin: ubah data tempat. Pengguna biasa tidak melihat tombol ini. */}
        {isAdmin ? (
          <View style={styles.adminActions}>
            <IconButton
              name="pencil"
              set="mci"
              iconSize={22}
              color="primaryDark"
              onPress={() => navigation.navigate(ROUTES.ADMIN_TAMBAH_TEMPAT, { place })}
              accessibilityLabel={`Edit ${place.name}`}
              testID="btn-edit-place"
            />
            <IconButton
              name="trash-can"
              set="mci"
              iconSize={22}
              color="danger"
              onPress={confirmDeletePlace}
              accessibilityLabel={`Hapus ${place.name}`}
              testID="btn-delete-place"
            />
          </View>
        ) : null}
      </View>

      <EventDetailModal
        event={modal?.type === 'event' ? modal.item : null}
        onClose={() => setModal(null)}
        // "Lihat tempat" hanya untuk acara di tempat lain; acara di tempat ini cukup ditutup
        onOpenPlace={
          modal?.item?.place_id && modal.item.place_id !== place.id
            ? (id) => {
                setModal(null);
                navigation.push(ROUTES.DETAIL_TEMPAT, { placeId: id });
              }
            : undefined
        }
      />
      <StoryDetailModal
        story={modal?.type === 'story' ? modal.item : null}
        placeName={place.name}
        onClose={() => setModal(null)}
        // "Lihat tempat" hanya bila kisahnya terkait tempat lain (sama dengan pop-up acara)
        relatedPlace={storyPlace && storyPlace.id !== place.id ? storyPlace : null}
        onOpenPlace={(p) => {
          setModal(null);
          navigation.push(ROUTES.DETAIL_TEMPAT, { placeId: p.id, place: p });
        }}
      />

      <View style={[styles.cta, { paddingBottom: insets.bottom + 14, paddingHorizontal: gutter }]}>
        <View style={styles.ctaInner}>
          <View style={styles.flex}>
            <AppText variant="caption" color="muted">
              Estimasi kunjungan
            </AppText>
            <AppText variant="h3">{`${place.default_visit_min} menit`}</AppText>
          </View>
          {selected ? (
            <Button title={`Lihat rencana (${plan.count})`} onPress={() => navigation.navigate(ROUTES.BUAT_ITINERARY)} style={styles.ctaBtn} />
          ) : (
            <Button title="Tambah ke rencana" onPress={() => addToPlan(place)} style={styles.ctaBtn} testID="btn-add" />
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  foodRail: { gap: 12, paddingVertical: 2 },
  root: { flex: 1, backgroundColor: COLORS.background },
  scroll: { paddingBottom: 24 },
  heroText: { position: 'absolute', bottom: 48, gap: 8 },
  title: { fontSize: 30, lineHeight: 36 },
  badges: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  loc: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flex: { flex: 1 },
  gallery: { position: 'absolute', gap: 10 },
  thumb: { width: 56, height: 56, borderRadius: 14, borderWidth: 2, borderColor: COLORS.glass, overflow: 'hidden' },
  thumbActive: { borderColor: COLORS.white, borderWidth: 3 },
  thumbImg: { width: '100%', height: '100%' },
  sheet: { marginTop: -32, borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, backgroundColor: COLORS.background, paddingTop: 22, alignItems: 'center' },
  routeFab: { position: 'absolute', top: -30, width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', zIndex: 2, ...SHADOW.float },
  inner: { width: '100%', maxWidth: MAX_WIDTH.form, gap: 14 },
  stats: { flexDirection: 'row', gap: 10 },
  dayRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, paddingHorizontal: 8, borderRadius: 8 },
  today: { backgroundColor: COLORS.primarySoft },
  list: { gap: 10 },
  mapCard: { overflow: 'hidden' },
  mapFooter: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  tplList: { gap: 12, paddingVertical: 4 },
  adminActions: { flexDirection: 'row', gap: 10 },
  topBar: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between' },
  cta: { backgroundColor: COLORS.card, paddingTop: 14, alignItems: 'center', ...SHADOW.nav },
  ctaInner: { width: '100%', maxWidth: MAX_WIDTH.form, flexDirection: 'row', alignItems: 'center', gap: 14 },
  ctaBtn: { flex: 1.6 },
});
