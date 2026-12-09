import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, FlatList, RefreshControl, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Button from '../components/Button';
import DeleteItineraryModal from '../components/DeleteItineraryModal';
import HeaderBar from '../components/HeaderBar';
import HeroCard from '../components/HeroCard';
import ListRowCard from '../components/ListRowCard';
import SectionHeader from '../components/SectionHeader';
import StateView from '../components/StateView';
import UnderlineTabs from '../components/UnderlineTabs';
import useApi from '../hooks/useApi';
import useResponsive from '../hooks/useResponsive';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../context/PlanContext';
import { useToast } from '../context/ToastContext';
import { getItineraries, getItinerary, deleteItinerary } from '../services/ApiService';
import { departureLabel, formatDateRange, formatDateShort, toISODate } from '../utils/format';
import { allStops, itineraryTitle, placeCount, statusOf, STATUS_LABELS, titleFromNames } from '../utils/itinerary';
import { ROUTES } from '../navigation/routes';
import { onItinerariesChanged } from '../utils/appEvents';
import { COLORS, STATUS_TONE } from '../theme/colors';
import { MAX_WIDTH } from '../theme/layout';

const FILTERS = [
  { key: 'semua', label: 'Semua' },
  { key: 'draft', label: 'Draft' },
  { key: 'selesai', label: 'Selesai' },
];

// Figma 22 · Rencana saya — Kartu Foto (tab Rencana)
// Tab Semua | Draft | Selesai, kartu foto besar untuk rencana terdekat yang akan berangkat,
// lalu "Rencana lainnya". Ikon tempat sampah di tiap kartu untuk menghapus itinerary.
export default function RencanaSayaScreen({ navigation }) {
  const { isLoggedIn, isAdmin, withAuth } = useAuth();
  const { gutter, columns } = useResponsive();
  const numColumns = columns(1, 2, 2);
  const [filter, setFilter] = useState('semua');
  const [toDelete, setToDelete] = useState(null); // itinerary yang sedang dikonfirmasi untuk dihapus
  const [deleting, setDeleting] = useState(false);
  const toast = useToast();
  const plan = usePlan();
  const today = toISODate();

  // Draft yang belum disusun: tempat & kuliner yang dipilih lewat tombol + di kartu.
  // Tampil paling atas; diketuk → Buat Itinerary untuk menyusunnya.
  const pendingPlaces = plan.selectedIds.map((pid) => plan.placesById[pid] || { id: pid, name: pid });
  const pendingCount = plan.count;
  const pending =
    pendingCount > 0 && filter !== 'selesai' ? (
      <ListRowCard
        place={pendingPlaces[0]}
        title={titleFromNames([...pendingPlaces.map((p) => p.name), ...plan.foods.map((f) => f.name)], 'Rencana baru')}
        meta={`${pendingCount} dipilih · belum disusun`}
        metaIcon="create-outline"
        status={{ label: STATUS_LABELS.draft, tone: STATUS_TONE.draft }}
        onPress={() => navigation.navigate(ROUTES.BUAT_ITINERARY)}
        testID="pending-draft"
      />
    ) : null;

  // GET /itineraries hanya mengirim ringkasan (id, status, tanggal, jumlah hari) tanpa daftar tempat,
  // sehingga judul jatuh ke "Itinerary baru". Lengkapi tiap item dengan detailnya agar judul & foto
  // di kartu sama dengan Detail Itinerary. Bila satu detail gagal, ringkasannya tetap tampil.
  const loadItineraries = async () => {
    const list = (await withAuth(getItineraries)) || [];
    return Promise.all(
      list.map(async (i) => {
        if (i.day_plans) return i;
        try {
          return { ...i, ...(await withAuth(getItinerary, i.id)) };
        } catch {
          return i;
        }
      }),
    );
  };
  const { data, setData, loading, error, refreshing, refetch, reload } = useApi(loadItineraries, [isLoggedIn], { immediate: false });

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

  // Muat ulang juga saat layar lain mengubah itinerary (mis. admin menambah tempat ke draft),
  // karena event fokus tidak selalu terpicu saat kembali dari layar di atas tab.
  const latest = useRef({ isLoggedIn, data, refetch, reload });
  latest.current = { isLoggedIn, data, refetch, reload };
  useEffect(
    () =>
      onItinerariesChanged(() => {
        const s = latest.current;
        if (!s.isLoggedIn) return;
        if (s.data) s.refetch();
        else s.reload();
      }),
    [],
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

  // Ikon tempat sampah di kartu (atau tekan lama kartu) → hapus itinerary; juga ada di Detail Itinerary
  const confirmDelete = (item) => setToDelete(item);
  const doDelete = async () => {
    const item = toDelete;
    setDeleting(true);
    try {
      await withAuth(deleteItinerary, item.id);
      setData((prev) => (prev || []).filter((i) => i.id !== item.id));
      toast.show({ tone: 'remove', message: 'Itinerary dihapus', detail: itineraryTitle(item) });
    } catch (e) {
      toast.show({ tone: 'error', message: 'Gagal menghapus itinerary', detail: e.message });
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  };

  const statusBadge = (item) => {
    const s = statusOf(item);
    return { label: STATUS_LABELS[s], tone: STATUS_TONE[s] };
  };

  const header = (
    <View style={styles.listHeader}>
      <UnderlineTabs items={FILTERS} value={filter} onChange={setFilter} />
      {pending}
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
            onDelete={() => confirmDelete(featured)}
            deleteTestID={`itinerary-${featured.id}-delete`}
          />
      ) : null}
      {others.length ? <SectionHeader title="Rencana lainnya" /> : null}
    </View>
  );

  const footer = (
    <View style={styles.footer}>
      {/* Admin menyusun rencana untuk dibagikan sebagai template */}
      <Button title={isAdmin ? 'Buat template baru' : 'Buat itinerary baru'} onPress={() => navigation.navigate(ROUTES.BUAT_ITINERARY)} />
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
          featured || pending ? null : <StateView compact empty emptyIcon="calendar-outline" emptyTitle="Belum ada itinerary" emptyText="Ketuk hati di kartu Jelajahi lalu susun rencanamu." />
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
              onDelete={() => confirmDelete(item)}
              testID={`itinerary-${item.id}`}
            />
          </View>
        )}
      />
    );
  }

  return (
    <View style={styles.root}>
      <HeaderBar large title="Rencana saya" />
      {body}
      <DeleteItineraryModal
        visible={!!toDelete}
        title={toDelete ? itineraryTitle(toDelete) : ''}
        dateLabel={toDelete?.start_date ? formatDateRange(toDelete.start_date, toDelete.days) : null}
        loading={deleting}
        onConfirm={doDelete}
        onClose={() => setToDelete(null)}
      />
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
