import { useCallback, useMemo, useState } from 'react';
import { View, FlatList, RefreshControl, Alert, Modal, StyleSheet } from 'react-native';
import AppText from '../components/AppText';
import Avatar from '../components/Avatar';
import BottomSheet from '../components/BottomSheet';
import CategoryChips from '../components/CategoryChips';
import CustomInput from '../components/CustomInput';
import EventAnnouncement from '../components/EventAnnouncement';
import HeaderBar from '../components/HeaderBar';
import Icon from '../components/Icon';
import IconButton from '../components/IconButton';
import PlacePhotoCard from '../components/PlacePhotoCard';
import Segmented from '../components/Segmented';
import StateView from '../components/StateView';
import XplorCard from '../components/XplorCard';
import useApi from '../hooks/useApi';
import useResponsive from '../hooks/useResponsive';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../context/PlanContext';
import { getPlaces, getEvents, getNearbyFood } from '../services/ApiService';
import { START_POINTS } from '../data/constants';
import { addDays, toISODate } from '../utils/format';
import { haversineKm } from '../utils/geo';
import { ALL_FILTER, CATEGORIES, getCategoryLabel } from '../data/categories';
import { ROUTES } from '../navigation/routes';
import { COLORS } from '../theme/colors';
import { MAX_WIDTH } from '../theme/layout';

// Figma 17 · Jelajahi — Kartu Foto (US-01)
// Header: lonceng = pengumuman acara budaya 7 hari ke depan, avatar = Profil.
// Cari + tombol filter (ruang terbuka / dalam ruangan), chip kategori, lalu kartu foto besar.
// Hati di kartu = tambah/hapus dari rencana (jumlahnya tampil di tombol + tab bar).
// Pengumuman acara HARI INI tampil di atas daftar; kartu Xplor Bandung disisipkan setelah kartu kedua.
const CITY_CENTER = START_POINTS[0]; // Alun-Alun Bandung, acuan jarak di kartu
const SPACE_OPTIONS = [
  { key: 'semua', label: 'Semua' },
  { key: 'outdoor', label: 'Ruang terbuka' },
  { key: 'indoor', label: 'Dalam ruangan' },
];
const XPLOR_ITEM = { id: '__xplor', __xplor: true };

export default function JelajahiScreen({ navigation }) {
  const { user } = useAuth();
  const plan = usePlan();
  const { gutter, columns } = useResponsive();
  const numColumns = columns(1, 2, 3); // HP 1 kolom, layar lebar 2, tablet 3
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(ALL_FILTER.key);
  const [space, setSpace] = useState('semua');
  const [sheet, setSheet] = useState(null); // 'filter' | 'events' | null

  const { data, loading, error, refreshing, refetch, reload } = useApi(() => getPlaces(), []);
  const places = useMemo(() => data?.items || [], [data]);

  const today = toISODate();
  const events = useApi(() => getEvents(null, today, addDays(today, 3)), [today]);
  const food = useApi(() => getNearbyFood(CITY_CENTER.lat, CITY_CENTER.lon), []);
  const weekEvents = events.data || [];
  const todayEvents = weekEvents.filter((e) => e.date === today);

  const refreshAll = useCallback(() => {
    refetch();
    events.refetch();
    food.refetch();
  }, [refetch, events, food]);

  // Chip kategori dibentuk dari data (urutan mengikuti daftar kategori aplikasi)
  const chips = useMemo(() => {
    const present = [...new Set(places.map((p) => p.category))];
    const known = CATEGORIES.filter((c) => present.includes(c.key)).map((c) => ({ key: c.key, label: c.label }));
    const unknown = present.filter((k) => !CATEGORIES.some((c) => c.key === k)).map((k) => ({ key: k, label: getCategoryLabel(k) }));
    return [ALL_FILTER, ...known, ...unknown];
  }, [places]);

  // useMemo: filter dihitung ulang hanya saat data, kategori, jenis ruang, atau kata kunci berubah
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return places.filter((p) => {
      const byCat = filter === ALL_FILTER.key || p.category === filter;
      const bySpace = space === 'semua' || (space === 'outdoor' ? p.outdoor : !p.outdoor);
      const byQuery = !q || p.name.toLowerCase().includes(q) || String(p.region_name || '').toLowerCase().includes(q);
      return byCat && bySpace && byQuery;
    });
  }, [places, filter, space, query]);

  const browsing = !query.trim(); // info tambahan disembunyikan saat mencari
  const showXplorInline = browsing && numColumns === 1;
  const listData = useMemo(() => {
    if (!showXplorInline || filtered.length < 2) return filtered;
    return [...filtered.slice(0, 2), XPLOR_ITEM, ...filtered.slice(2)];
  }, [filtered, showXplorInline]);

  const openPlace = useCallback((place) => navigation.navigate(ROUTES.DETAIL_TEMPAT, { placeId: place.id, place }), [navigation]);
  const toggle = useCallback((place) => plan.toggle(place), [plan]);
  const distanceTo = (p) => (p.lat != null ? haversineKm(CITY_CENTER, p) * 1000 : null);
  const cellPad = numColumns > 1 ? 6 : 0;

  const showEvent = (e) =>
    Alert.alert(e.title, [e.summary, e.time ? `Mulai pukul ${e.time}` : null].filter(Boolean).join('\n\n'), [
      { text: 'Tutup', style: 'cancel' },
      ...(e.place_id
        ? [
            {
              text: 'Lihat tempat',
              onPress: () => {
                setSheet(null);
                navigation.navigate(ROUTES.DETAIL_TEMPAT, { placeId: e.place_id });
              },
            },
          ]
        : []),
    ]);
  const showFood = (f) => Alert.alert(f.name, [f.cuisine ? `Jenis masakan: ${f.cuisine}` : null, 'Sumber: Xplor Bandung'].filter(Boolean).join('\n'));

  const xplor = <XplorCard items={food.data || []} loading={food.loading} error={food.error} onPressItem={showFood} />;

  const header = (
    <View style={styles.listHeader}>
      <View style={styles.searchRow}>
        <View style={styles.flex}>
          <CustomInput icon="search" rounded placeholder="Cari tempat di Bandung Raya" value={query} onChangeText={setQuery} returnKeyType="search" clearButtonMode="while-editing" testID="search" />
        </View>
        <View>
          <IconButton name="options-outline" size={50} iconSize={22} onPress={() => setSheet('filter')} accessibilityLabel="Filter jenis tempat" style={styles.filterBtn} />
          {space !== 'semua' ? <View style={styles.filterDot} /> : null}
        </View>
      </View>
      <CategoryChips items={chips} selected={filter} onSelect={setFilter} style={{ marginHorizontal: -gutter }} />
      {browsing ? <EventAnnouncement title="Hari ini ada acara budaya" events={todayEvents} onPressEvent={showEvent} /> : null}
      {browsing && numColumns > 1 ? xplor : null}
    </View>
  );

  return (
    <View style={styles.root}>
      <HeaderBar
        large
        title="Jelajahi"
        subtitle={
          <View style={styles.loc}>
            <Icon name="location-outline" size={14} color="primaryDark" />
            <AppText variant="bodySm" color="textSecondary">{`Bandung Raya · ${data?.total ?? places.length} tempat`}</AppText>
          </View>
        }
        right={
          <View style={styles.headerRight}>
            <View>
              <IconButton
                name="notifications-outline"
                size={44}
                onPress={() => setSheet('events')}
                accessibilityLabel={weekEvents.length ? `Pengumuman, ${weekEvents.length} acara dalam 3 hari ke depan` : 'Pengumuman'}
                style={styles.bell}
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
          data={listData}
          numColumns={numColumns}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={header}
          contentContainerStyle={{ paddingHorizontal: gutter - cellPad, paddingBottom: 24 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshAll} tintColor={COLORS.primary} colors={[COLORS.primary]} />}
          initialNumToRender={5}
          windowSize={7}
          ListEmptyComponent={<StateView compact empty emptyTitle="Tempat tidak ditemukan" emptyText="Coba kata kunci lain, kategori Semua, atau hapus filter." />}
          renderItem={({ item }) => (
            <View style={{ width: `${100 / numColumns}%`, paddingHorizontal: cellPad, paddingVertical: 7 }}>
              {item.__xplor ? (
                xplor
              ) : (
                <PlacePhotoCard place={item} distanceM={distanceTo(item)} onPress={() => openPlace(item)} selected={plan.isSelected(item.id)} onToggleSelect={toggle} />
              )}
            </View>
          )}
        />
      )}

      <Modal visible={sheet !== null} transparent animationType="fade" onRequestClose={() => setSheet(null)}>
        <BottomSheet onClose={() => setSheet(null)}>
          {sheet === 'filter' ? (
            <>
              <AppText variant="h3">Filter tempat</AppText>
              <AppText variant="label" color="textSecondary">
                Jenis ruang
              </AppText>
              <Segmented options={SPACE_OPTIONS} value={space} onChange={setSpace} />
              <AppText variant="caption" color="muted">
                Ruang terbuka mendapat peringatan RAIN_RISK bila peluang hujan 70% atau lebih.
              </AppText>
            </>
          ) : (
            <>
              <AppText variant="h3">Pengumuman</AppText>
              {weekEvents.length ? (
                <EventAnnouncement title="Acara budaya hari ini sampai 3 hari ke depan" events={weekEvents} max={10} onPressEvent={showEvent} />
              ) : (
                <AppText variant="bodySm" color="textSecondary">
                  {events.error ? 'Kalender Budaya sedang tidak tersedia.' : 'Belum ada acara budaya dalam 7 hari ke depan.'}
                </AppText>
              )}
            </>
          )}
        </BottomSheet>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  list: { width: '100%', maxWidth: MAX_WIDTH.list, alignSelf: 'center' },
  listHeader: { gap: 14, paddingBottom: 4, paddingTop: 4 },
  loc: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bell: { borderWidth: 1, borderColor: COLORS.border },
  bellDot: { position: 'absolute', top: 9, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: COLORS.danger, borderWidth: 1.5, borderColor: COLORS.white },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  filterBtn: { borderWidth: 1, borderColor: COLORS.border },
  filterDot: { position: 'absolute', top: 10, right: 11, width: 9, height: 9, borderRadius: 5, backgroundColor: COLORS.accent },
});
