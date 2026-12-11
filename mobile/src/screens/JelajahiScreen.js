import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, FlatList, ScrollView, RefreshControl, StyleSheet } from 'react-native';
import AppText from '../components/AppText';
import AgentRow from '../components/AgentRow';
import ApplicationCard from '../components/ApplicationCard';
import AnnouncementModal from '../components/AnnouncementModal';
import Avatar from '../components/Avatar';
import CategoryChips from '../components/CategoryChips';
import SpaceFilterModal, { spaceLabel } from '../components/SpaceFilterModal';
import CustomInput from '../components/CustomInput';
import EventBannerCarousel from '../components/EventBannerCarousel';
import FoodPhotoCard from '../components/FoodPhotoCard';
import HeaderBar from '../components/HeaderBar';
import IconButton from '../components/IconButton';
import LineTabs from '../components/LineTabs';
import PlacePhotoCard from '../components/PlacePhotoCard';
import SectionHeader from '../components/SectionHeader';
import StateView from '../components/StateView';
import TemplateHint from '../components/TemplateHint';
import { EventDetailModal } from '../components/CultureModals';
import useApi from '../hooks/useApi';
import useResponsive from '../hooks/useResponsive';
import useApplicationReview from '../hooks/useApplicationReview';
import { useAuth } from '../context/AuthContext';
import { useLocation } from '../context/LocationContext';
import { usePlan } from '../context/PlanContext';
import { adminGetApplications, getPlaces, getEvents, getNearbyFood } from '../services/ApiService';
import { useAdminAgents } from '../services/agentStore';
import { START_POINTS } from '../data/constants';
import { addDays, toISODate } from '../utils/format';
import { buildExploreList } from '../utils/explore';
import { greeting } from '../utils/greeting';
import { onApplicationsChanged } from '../utils/appEvents';
import { ALL_FILTER, KULINER_FILTER, CATEGORIES, getCategory } from '../data/categories';
import { ROUTES } from '../navigation/routes';
import { COLORS } from '../theme/colors';
import { MAX_WIDTH } from '../theme/layout';

const CITY_CENTER = START_POINTS[0]; // pusat pencarian kuliner (15 km dari Alun-Alun)
const NEAREST_COUNT = 6; // jumlah kartu di carousel "Paling dekat"
const RAIL_CARD = 264; // lebar kartu di carousel (kartu berikutnya mengintip di kanan)
// Khusus admin (Figma 66 & 67): tab Tempat / Agen di bawah kolom cari
const ADMIN_TABS = [
  { key: 'tempat', label: 'Tempat' },
  { key: 'agen', label: 'Agen' },
];
const HINT = 'Klik tempat untuk melihat detail dan menambahkannya ke rencanamu!';
const ADMIN_HINT = 'Yuk, kelola aplikasi Bolang!';

export default function JelajahiScreen({ navigation }) {
  const { user, isAdmin, withAuth } = useAuth();
  const plan = usePlan();
  const location = useLocation();
  const { gutter, columns } = useResponsive();
  const numColumns = columns(1, 2, 3); // HP 1 kolom, layar lebar 2, tablet 3
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(ALL_FILTER.key); // chip kategori
  const [space, setSpace] = useState('semua'); // filter pop-up: 'semua' | 'indoor' | 'outdoor'
  // modal: null | { type: 'filter' } | { type: 'announce' } | { type: 'event', event, fromAnnounce }
  const [modal, setModal] = useState(null);
  // Admin saja: tab Agen menampilkan daftar agen mitra (wisatawan selalu melihat tampilan Tempat)
  const [adminTab, setAdminTab] = useState('tempat');
  const agentTab = isAdmin && adminTab === 'agen';
  // Data agen dari GET /admin/agents, diambil saat admin pertama kali membuka tab Agen
  const adminAgents = useAdminAgents({ enabled: agentTab });
  const agents = adminAgents.agents;
  // Pengajuan agen yang menunggu tinjauan (GET /admin/agent-applications?status=menunggu)
  const applications = useApi(() => (agentTab ? withAuth(adminGetApplications, { status: 'menunggu' }) : Promise.resolve(null)), [agentTab]);
  const refetchApplications = applications.refetch;
  useEffect(() => onApplicationsChanged(() => refetchApplications()), [refetchApplications]);
  const review = useApplicationReview();
  const pending = applications.data || [];

  const { data, loading, error, refreshing, refetch, reload } = useApi(() => getPlaces(), []);
  const places = useMemo(() => data?.items || [], [data]);

  const today = toISODate();
  const events = useApi(() => getEvents(null, today, addDays(today, 3)), [today]);
  // Kuliner se-Bandung Raya (15 km dari Alun-Alun), maksimal 20, urut dari yang terdekat
  const food = useApi(() => getNearbyFood(CITY_CENTER.lat, CITY_CENTER.lon, 15000, 20), []);
  const weekEvents = events.data || [];
  const todayEvents = weekEvents.filter((e) => e.date === today);
  // Banner: acara hari ini; bila tidak ada, acara 3 hari ke depan agar banner tetap terisi
  const bannerEvents = todayEvents.length ? todayEvents : weekEvents;

  const refreshAll = useCallback(() => {
    if (agentTab) {
      adminAgents.refetch();
      applications.refetch();
      return;
    }
    refetch();
    events.refetch();
    food.refetch();
  }, [refetch, events, food, agentTab, adminAgents, applications]);

  const foods = useMemo(() => food.data || [], [food.data]);

  // Kategori dari data (urutan mengikuti daftar kategori database di categories.js) + jumlahnya
  const categories = useMemo(() => {
    const counts = places.reduce((acc, p) => ({ ...acc, [p.category]: (acc[p.category] || 0) + 1 }), {});
    const present = Object.keys(counts);
    const known = CATEGORIES.filter((c) => present.includes(c.key)).map((c) => ({ ...c, count: counts[c.key] }));
    const unknown = present.filter((k) => !CATEGORIES.some((c) => c.key === k)).map((k) => ({ ...getCategory(k), count: counts[k] }));
    const kuliner = foods.length ? [{ ...KULINER_FILTER, count: foods.length }] : [];
    return [{ ...ALL_FILTER, icon: 'apps-outline', count: places.length + foods.length }, ...kuliner, ...known, ...unknown];
  }, [places, foods]);
  const chips = useMemo(() => categories.map(({ key, label, icon }) => ({ key, label, icon })), [categories]);

  // useMemo: daftar dihitung ulang hanya saat data, kategori, atau kata kunci berubah
  const listData = useMemo(() => buildExploreList({ places, foods, filter, space, query }), [places, foods, filter, space, query]);
  // jumlah hasil tiap pilihan filter (mengikuti chip kategori & kata kunci yang aktif)
  const spaceCounts = useMemo(
    () => Object.fromEntries(['semua', 'indoor', 'outdoor'].map((s) => [s, buildExploreList({ places, foods, filter, space: s, query }).length])),
    [places, foods, filter, query],
  );
  const onlyFood = filter === KULINER_FILTER.key;

  const browsing = !query.trim(); // info tambahan disembunyikan saat mencari
  const agentList = useMemo(() => {
    if (!agentTab) return [];
    const q = query.trim().toLowerCase();
    return agents.filter((a) => !q || a.name.toLowerCase().includes(q));
  }, [agentTab, agents, query]);
  const openAgent = useCallback((a) => navigation.navigate(ROUTES.ADMIN_DETAIL_AGEN, { agentId: a.id }), [navigation]);
  const openApplication = useCallback((app) => navigation.navigate(ROUTES.ADMIN_DETAIL_PENGAJUAN, { application: app }), [navigation]);
  const openPlace = useCallback((place) => navigation.navigate(ROUTES.DETAIL_TEMPAT, { placeId: place.id, place }), [navigation]);
  const openFood = useCallback((f) => navigation.navigate(ROUTES.DETAIL_KULINER, { food: f }), [navigation]);
  // Jarak dari posisi pengguna; kuliner tanpa koordinat memakai jarak dari server (dari Alun-Alun)
  const distanceTo = (p) => location.distanceTo(p);
  const foodDistance = (f) => (f.lat != null && f.lon != null ? location.distanceTo(f) : location.isLive ? null : f.distance_m);
  const cellPad = numColumns > 1 ? 6 : 0;

  // Carousel "Paling dekat": tempat & kuliner diurutkan dari jarak terpendek (tetap dicampur)
  const nearest = useMemo(() => {
    const withDistance = listData
      .map((item) => ({ item, d: item.kind === 'food' ? foodDistance(item.data) : distanceTo(item.data) }))
      .filter((x) => x.d != null)
      .sort((a, b) => a.d - b.d);
    return withDistance.slice(0, NEAREST_COUNT).map((x) => x.item);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listData, location.origin]);
  const hello = greeting(user?.name);
  const filterLabel = categories.find((c) => c.key === filter)?.label || 'Semua';
  const showAll = filter === ALL_FILTER.key && space === 'semua';
  const listTitle = [filter !== ALL_FILTER.key ? filterLabel : null, space !== 'semua' ? spaceLabel(space) : null].filter(Boolean).join(' · ');

  const openEvent = (e, fromAnnounce = false) => setModal({ type: 'event', event: e, fromAnnounce });
  const closeModal = () => setModal(null);

  const renderCard = (item, height) =>
    item.kind === 'food' ? (
      <FoodPhotoCard food={item.data} height={height} distanceM={foodDistance(item.data)} onPress={() => openFood(item.data)} selected={plan.isFoodSelected(item.data.id)} />
    ) : (
      <PlacePhotoCard place={item.data} height={height} distanceM={distanceTo(item.data)} onPress={() => openPlace(item.data)} selected={plan.isSelected(item.data.id)} />
    );

  const header = (
    <View style={styles.listHeader}>
      {/* Sapaan di bawah baris judul (lebar penuh, tidak sejajar lonceng & avatar) */}
      <View style={styles.hello} testID="greeting">
        <AppText variant="h3" color="primaryDark" numberOfLines={1}>
          {isAdmin ? 'Halo, Admin' : hello.title}
        </AppText>
        <AppText variant="body" color="muted">
          {isAdmin ? ADMIN_HINT : HINT}
        </AppText>
      </View>
      <View style={styles.searchRow}>
        <View style={styles.flex}>
          <CustomInput icon="search" rounded placeholder={isAdmin ? 'Cari tempat atau agen' : 'Cari tempat atau kuliner'} value={query} onChangeText={setQuery} returnKeyType="search" clearButtonMode="while-editing" testID="search" />
        </View>
        {agentTab ? null : (
          <View>
            <IconButton name="options-outline" size={50} iconSize={22} onPress={() => setModal({ type: 'filter' })} accessibilityLabel={`Filter indoor atau outdoor, sekarang ${spaceLabel(space)}`} style={styles.filterBtn} testID="btn-filter" />
            {space !== 'semua' ? <View style={styles.filterDot} /> : null}
          </View>
        )}
      </View>
      {isAdmin ? <LineTabs items={ADMIN_TABS} value={adminTab} onChange={setAdminTab} /> : null}
      {agentTab ? (
        <>
          {browsing && pending.length ? (
            <View style={styles.section} testID="pending-applications">
              <SectionHeader title="Pengajuan baru" meta={`${pending.length} menunggu`} />
              {pending.map((app) => (
                <ApplicationCard key={app.id} application={app} onPress={openApplication} onApprove={review.approve} onReject={review.askReject} busy={review.busy} />
              ))}
            </View>
          ) : null}
          <SectionHeader title={browsing ? 'Agen mitra' : `Hasil untuk "${query.trim()}"`} meta={`${agentList.length} agen`} />
        </>
      ) : (
        <>
          <CategoryChips items={chips} selected={filter} onSelect={setFilter} style={{ marginHorizontal: -gutter }} />
          {browsing && !isAdmin ? <TemplateHint onPress={() => navigation.navigate(ROUTES.TEMPLATE)} /> : null}
          {browsing ? <EventBannerCarousel events={bannerEvents} onPressEvent={(e) => openEvent(e)} /> : null}

          {browsing && showAll && nearest.length ? (
            <View style={styles.section}>
              <SectionHeader
                title={location.isLive ? 'Paling dekat denganmu' : 'Dekat Alun-Alun Bandung'}
                // tanpa izin lokasi: tawarkan memakai lokasi pengguna
                actionLabel={location.isLive ? undefined : 'Pakai lokasiku'}
                onAction={() => location.ask('terdekat')}
              />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginHorizontal: -gutter }}
                contentContainerStyle={[styles.rail, { paddingHorizontal: gutter }]}
                snapToInterval={RAIL_CARD + 12}
                decelerationRate="fast"
                testID="nearest-rail"
              >
                {nearest.map((item) => (
                  <View key={`near-${item.key}`} style={{ width: RAIL_CARD }}>
                    {renderCard(item, 230)}
                  </View>
                ))}
              </ScrollView>
            </View>
          ) : null}

          <SectionHeader
            title={!browsing ? `Hasil untuk "${query.trim()}"` : showAll ? 'Jelajahi semua' : listTitle}
          />
        </>
      )}
    </View>
  );

  return (
    <View style={styles.root}>
      <HeaderBar
        large
        title="Jelajahi"
        right={
          <View style={styles.headerRight}>
            <View>
              <IconButton
                name="notifications-outline"
                tone="primary"
                size={44}
                onPress={() => setModal({ type: 'announce' })}
                accessibilityLabel={weekEvents.length ? `Pengumuman, ${weekEvents.length} acara dalam 3 hari ke depan` : 'Pengumuman'}
                style={[styles.bell, { backgroundColor: COLORS.primaryDeep }]}
                testID="btn-bell"
              />
              {weekEvents.length ? <View style={styles.bellDot} /> : null}
            </View>
            <Avatar name={user?.name} onPress={() => navigation.navigate(ROUTES.PROFIL)} />
          </View>
        }
      />
      {loading && !data ? (
        <StateView loading />
      ) : error && !data ? (
        <StateView error={error} onRetry={reload} />
      ) : (
        <FlatList
          key={numColumns} // wajib: paksa render ulang saat jumlah kolom berubah
          style={styles.list}
          data={agentTab ? agentList : listData}
          numColumns={numColumns}
          keyExtractor={(item) => (agentTab ? `agent-${item.id}` : item.key)}
          ListHeaderComponent={header}
          contentContainerStyle={{ paddingHorizontal: gutter - cellPad, paddingBottom: 24 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={agentTab ? adminAgents.refreshing : refreshing} onRefresh={refreshAll} tintColor={COLORS.primary} colors={[COLORS.primary]} />}
          initialNumToRender={5}
          windowSize={7}
          ListEmptyComponent={
            agentTab && adminAgents.loading ? (
              <StateView compact loading />
            ) : agentTab && adminAgents.error && !adminAgents.loaded ? (
              <StateView compact error={adminAgents.error} onRetry={adminAgents.refetch} />
            ) : agentTab && !agents.length ? (
              <StateView compact empty emptyIcon="briefcase-outline" emptyTitle="Belum ada agen" emptyText="Agen mitra muncul di sini setelah pengajuannya kamu setujui." />
            ) : agentTab ? (
              <StateView compact empty emptyTitle="Agen tidak ditemukan" emptyText="Coba kata kunci lain." />
            ) : onlyFood && food.error ? (
              <StateView compact error={food.error} onRetry={food.refetch} />
            ) : onlyFood ? (
              <StateView compact empty emptyTitle="Kuliner tidak ditemukan" emptyText="Coba kata kunci lain atau pilih kategori Semua." />
            ) : (
              <StateView compact empty emptyTitle="Tempat tidak ditemukan" emptyText="Coba kata kunci lain atau pilih kategori Semua." />
            )
          }
          renderItem={({ item }) => (
            <View style={{ width: `${100 / numColumns}%`, paddingHorizontal: cellPad, paddingVertical: 7 }}>
              {agentTab ? <AgentRow agent={item} onPress={openAgent} /> : renderCard(item, 200)}
            </View>
          )}
        />
      )}

      <SpaceFilterModal
        visible={modal?.type === 'filter'}
        selected={space}
        counts={spaceCounts}
        onApply={(key) => {
          setSpace(key);
          closeModal();
        }}
        onClose={closeModal}
      />

      {review.dialog}

      <AnnouncementModal visible={modal?.type === 'announce'} events={weekEvents} error={events.error} onClose={closeModal} onOpenEvent={(e) => openEvent(e, true)} />

      <EventDetailModal
        event={modal?.type === 'event' ? modal.event : null}
        onClose={closeModal}
        onBack={modal?.fromAnnounce ? () => setModal({ type: 'announce' }) : undefined}
        onOpenPlace={(placeId) => {
          closeModal();
          navigation.navigate(ROUTES.DETAIL_TEMPAT, { placeId });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  list: { width: '100%', maxWidth: MAX_WIDTH.list, alignSelf: 'center' },
  listHeader: { gap: 16, paddingBottom: 4, paddingTop: 4 },
  hello: { gap: 2 },
  section: { gap: 10 },
  rail: { gap: 12, paddingVertical: 2 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bell: { borderWidth: 1, borderColor: COLORS.border },
  bellDot: { position: 'absolute', top: 9, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: COLORS.danger, borderWidth: 1.5, borderColor: COLORS.white },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  filterBtn: { borderWidth: 1, borderColor: COLORS.border },
  filterDot: { position: 'absolute', top: 10, right: 11, width: 9, height: 9, borderRadius: 5, backgroundColor: COLORS.accent },
});
