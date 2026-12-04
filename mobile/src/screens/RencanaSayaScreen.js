import { useCallback, useMemo, useState } from 'react';
import { View, FlatList, RefreshControl, Alert, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import AppText from '../components/AppText';
import Button from '../components/Button';
import HeaderBar from '../components/HeaderBar';
import HeroCard from '../components/HeroCard';
import ListRowCard from '../components/ListRowCard';
import SectionHeader from '../components/SectionHeader';
import StateView from '../components/StateView';
import UnderlineTabs from '../components/UnderlineTabs';
import useApi from '../hooks/useApi';
import useResponsive from '../hooks/useResponsive';
import { useAuth } from '../context/AuthContext';
import { getItineraries, deleteItinerary } from '../services/ApiService';
import { departureLabel, formatDateRange, formatDateShort, toISODate } from '../utils/format';
import { allStops, itineraryTitle, placeCount, statusOf, STATUS_LABELS } from '../utils/itinerary';
import { ROUTES } from '../navigation/routes';
import { COLORS, STATUS_TONE } from '../theme/colors';
import { MAX_WIDTH } from '../theme/layout';

const FILTERS = [
  { key: 'semua', label: 'Semua' },
  { key: 'draft', label: 'Draft' },
  { key: 'selesai', label: 'Selesai' },
];

// Figma 22 · Rencana saya — Kartu Foto (tab Rencana)
// Tab Semua | Draft | Selesai, kartu foto besar untuk rencana terdekat yang akan berangkat,
// lalu "Rencana lainnya". Tekan lama kartu mana pun untuk menghapus itinerary.
export default function RencanaSayaScreen({ navigation }) {
  const { isLoggedIn, withAuth } = useAuth();
  const { gutter, columns } = useResponsive();
  const numColumns = columns(1, 2, 2);
  const [filter, setFilter] = useState('semua');
  const today = toISODate();

  const { data, setData, loading, error, refreshing, refetch, reload } = useApi(() => withAuth(getItineraries), [isLoggedIn], { immediate: false });

  // Muat ulang setiap kali tab dibuka (mis. setelah membuat itinerary baru)
  useFocusEffect(
    useCallback(() => {
      if (!isLoggedIn) {
        setData(null); // jangan tampilkan data akun sebelumnya
        return;
      }
      if (data) refetch();
      else reload();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isLoggedIn]),
  );

  const items = useMemo(() => {
    const list = data || [];
    if (filter === 'selesai') return list.filter((i) => i.status === 'selesai');
    if (filter === 'draft') return list.filter((i) => i.status !== 'selesai');
    return list;
  }, [data, filter]);

  // Kartu unggulan: rencana belum selesai yang paling dekat berangkat; bila tidak ada, yang pertama
  const featured = useMemo(() => {
    const upcoming = items.filter((i) => i.status !== 'selesai' && i.start_date >= today).sort((a, b) => a.start_date.localeCompare(b.start_date));
    return upcoming[0] || items[0] || null;
  }, [items, today]);
  const others = useMemo(() => items.filter((i) => i !== featured), [items, featured]);

  const openItinerary = (item) => navigation.navigate(ROUTES.DETAIL_ITINERARY, { id: item.id, itinerary: item });

  // Tekan lama kartu → hapus itinerary (juga tersedia lewat ikon tempat sampah di Detail Itinerary)
  const confirmDelete = (item) =>
    Alert.alert('Hapus itinerary?', `"${itineraryTitle(item)}" akan dihapus permanen.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          try {
            await withAuth(deleteItinerary, item.id);
            setData((prev) => (prev || []).filter((i) => i.id !== item.id));
          } catch (e) {
            Alert.alert('Gagal menghapus', e.message);
          }
        },
      },
    ]);

  const statusBadge = (item) => {
    const s = statusOf(item);
    return { label: STATUS_LABELS[s], tone: STATUS_TONE[s] };
  };

  const header = (
    <View style={styles.listHeader}>
      <UnderlineTabs items={FILTERS} value={filter} onChange={setFilter} />
      {featured ? (
          <HeroCard
            place={allStops(featured)[0]?.place_snapshot}
            title={itineraryTitle(featured)}
            subtitle={`${formatDateRange(featured.start_date, featured.days, { short: true })} · ${featured.days} hari · ${placeCount(featured)} tempat`}
            topLeft={featured.status !== 'selesai' && departureLabel(featured.start_date, today) ? { label: departureLabel(featured.start_date, today), tone: 'green' } : null}
            topRight={statusBadge(featured)}
            height={168}
            onPress={() => openItinerary(featured)}
            onLongPress={() => confirmDelete(featured)}
          />
      ) : null}
      {others.length ? <SectionHeader title="Rencana lainnya" meta={`${others.length} rencana`} /> : null}
    </View>
  );

  const footer = (
    <View style={styles.footer}>
      <Button title="Buat itinerary baru" onPress={() => navigation.navigate(ROUTES.BUAT_ITINERARY)} />
      {data?.length ? (
        <AppText variant="caption" color="muted" align="center">
          Tekan lama kartu untuk menghapus itinerary.
        </AppText>
      ) : null}
    </View>
  );

  const cellPad = numColumns > 1 ? 6 : 0;

  let body;
  if (!isLoggedIn) {
    body = (
      <View style={[styles.flex, { paddingHorizontal: gutter }]}>
        <StateView
          empty
          emptyIcon="lock-closed-outline"
          emptyTitle="Masuk untuk melihat rencanamu"
          emptyText="Itinerary disimpan di akun agar bisa diubah, ditandai selesai, dan dibagikan sebagai template."
          emptyAction={<Button title="Masuk atau daftar" size="sm" onPress={() => navigation.navigate(ROUTES.AUTH)} />}
        />
      </View>
    );
  } else if (loading && !data) {
    body = <StateView loading />;
  } else if (error && !data) {
    body = <StateView error={error} onRetry={reload} />;
  } else {
    body = (
      <FlatList
        key={numColumns}
        style={styles.list}
        data={others}
        numColumns={numColumns}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        contentContainerStyle={{ paddingHorizontal: gutter - cellPad, paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refetch} tintColor={COLORS.primary} colors={[COLORS.primary]} />}
        ListEmptyComponent={
          featured ? null : <StateView compact empty emptyIcon="calendar-outline" emptyTitle="Belum ada itinerary" emptyText="Ketuk hati di kartu Jelajahi lalu susun rencanamu." />
        }
        renderItem={({ item }) => (
          <View style={{ width: `${100 / numColumns}%`, paddingHorizontal: cellPad, paddingVertical: 6 }}>
            <ListRowCard
              place={allStops(item)[0]?.place_snapshot}
              title={itineraryTitle(item)}
              meta={`${formatDateShort(item.start_date)} · ${placeCount(item)} tempat`}
              metaIcon="calendar-outline"
              status={statusBadge(item)}
              onPress={() => openItinerary(item)}
              onLongPress={() => confirmDelete(item)}
              testID={`itinerary-${item.id}`}
            />
          </View>
        )}
      />
    );
  }

  return (
    <View style={styles.root}>
      <HeaderBar large title="Rencana saya" subtitle="Itinerary yang kamu susun" />
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1, width: '100%', maxWidth: MAX_WIDTH.content, alignSelf: 'center' },
  list: { width: '100%', maxWidth: MAX_WIDTH.list, alignSelf: 'center' },
  listHeader: { gap: 16, paddingTop: 4, paddingBottom: 6 },
  footer: { gap: 10, paddingTop: 14, width: '100%', maxWidth: MAX_WIDTH.form, alignSelf: 'center' },
});
