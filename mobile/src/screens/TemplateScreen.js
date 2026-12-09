import { useMemo, useState } from 'react';
import { View, FlatList, StyleSheet } from 'react-native';
import AppModal from '../components/AppModal';
import AppText from '../components/AppText';
import CategoryChips from '../components/CategoryChips';
import HeaderBar from '../components/HeaderBar';
import ListRowCard from '../components/ListRowCard';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import StateView from '../components/StateView';
import TemplateCard from '../components/TemplateCard';
import useApi from '../hooks/useApi';
import useResponsive from '../hooks/useResponsive';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { useToast } from '../context/ToastContext';
import { deleteTemplate, getPlaces, getTemplates } from '../services/ApiService';
import { templateTitle } from '../utils/itinerary';
import { ROUTES } from '../navigation/routes';
import { COLORS, PALETTE } from '../theme/colors';
import { MAX_WIDTH } from '../theme/layout';

const DAY_FILTERS = [
  { key: 'all', label: 'Semua' },
  { key: '1', label: '1 hari' },
  { key: '2', label: '2 hari' },
  { key: '3', label: '3+ hari' },
];

// Figma 07 · Template — US-06
export default function TemplateScreen({ navigation }) {
  const { gutter, columns } = useResponsive();
  const numColumns = columns(1, 2, 3);
  const [days, setDays] = useState('all');
  const [open, setOpen] = useState(null); // template yang sedang dilihat (modal Figma 25)
  const { isAdmin, withAuth } = useAuth(); // admin tidak memakai template, tapi boleh menghapusnya
  const dialog = useDialog();
  const toast = useToast();

  const { data, setData, loading, error, refreshing, refetch, reload } = useApi(() => getTemplates(), []);
  const { data: catalog } = useApi(() => getPlaces(), []);
  const byId = useMemo(() => Object.fromEntries((catalog?.items || []).map((p) => [p.id, p])), [catalog]);

  const all = data || [];
  const partners = all.filter((t) => t.featured || t.partner_label);
  const publicList = useMemo(
    () =>
      all
        .filter((t) => !(t.featured || t.partner_label))
        .filter((t) => days === 'all' || (days === '3' ? t.days >= 3 : t.days === Number(days))),
    [all, days],
  );

  const applyTemplate = (t) => setOpen(t);
  const startFromTemplate = (t) => {
    setOpen(null);
    navigation.navigate(ROUTES.BUAT_ITINERARY, { prefill: { place_ids: t.place_ids, days: t.days, title: templateTitle(t, byId) } });
  };
  // Admin: hapus template. Pop-up template ditutup dulu karena iOS tidak bisa menumpuk dua Modal.
  const confirmDeleteTemplate = (t) => {
    const title = templateTitle(t, byId);
    setOpen(null);
    setTimeout(
      () =>
        dialog.alert(
          'Hapus template ini?',
          `${title} tidak akan tampil lagi di Template. Itinerary asalnya tidak ikut terhapus.`,
          [
            { text: 'Batal', style: 'cancel' },
            {
              text: 'Hapus template',
              style: 'destructive',
              onPress: async () => {
                try {
                  await withAuth(deleteTemplate, t.id);
                  setData((prev) => (prev || []).filter((x) => x.id !== t.id));
                  toast.show({ tone: 'remove', message: 'Template dihapus', detail: title });
                } catch (e) {
                  toast.show({ tone: 'error', message: 'Gagal menghapus template', detail: e.message });
                }
              },
            },
          ],
          { tone: 'danger', },
        ),
      400,
    );
  };
  const openStops = (open?.place_ids || []).map((id) => byId[id] || { id, name: id });

  const templateModal = (
    <AppModal
      visible={!!open}
      onClose={() => setOpen(null)}
      tone="primary"
      title={open ? templateTitle(open, byId) : ''}
      highlight={open ? { strong: `${open.days} hari`, text: `${openStops.length} tempat` } : null}
      primary={
        !open
          ? null
          : isAdmin
            ? { title: 'Hapus template', variant: 'danger', icon: 'trash-outline', onPress: () => confirmDeleteTemplate(open), testID: 'btn-delete-template' }
            : { title: 'Pakai template', icon: 'copy-outline', onPress: () => startFromTemplate(open), testID: 'btn-use-template' }
      }
      testID="template-modal"
    >
      {/* Urutan kunjungan: nomor dipakai karena ini memang urutan rute */}
      <View style={styles.stops}>
        {openStops.map((p, i) => (
          <View key={p.id} style={styles.stop}>
            <View style={styles.num}>
              <AppText variant="label" color="primaryDark">
                {i + 1}
              </AppText>
            </View>
            <View style={styles.flex}>
              <AppText variant="title" numberOfLines={1}>
                {p.name}
              </AppText>
              {p.region_name ? (
                <AppText variant="caption" color="muted" numberOfLines={1}>
                  {p.region_name}
                </AppText>
              ) : null}
            </View>
          </View>
        ))}
      </View>
    </AppModal>
  );

  if (loading && !data) {
    return (
      <View style={styles.root}>
        <HeaderBar large title="Template" subtitle="Rencana selesai yang bisa dipakai ulang" />
        <StateView loading />
        {templateModal}
      </View>
    );
  }

  return (
    <Screen
      header={<HeaderBar large title="Template" subtitle="Rencana selesai yang bisa dipakai ulang" />}
      maxWidth={MAX_WIDTH.list}
      refreshing={refreshing}
      onRefresh={refetch}
    >
      {error && !data ? <StateView error={error} onRetry={reload} /> : null}

      {partners.length ? (
        <>
          <SectionHeader title="Rute unggulan mitra" />
          <FlatList
            horizontal
            data={partners}
            keyExtractor={(t) => t.id}
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -gutter }}
            contentContainerStyle={[styles.hList, { paddingHorizontal: gutter }]}
            renderItem={({ item }) => <TemplateCard template={item} title={templateTitle(item, byId)} coverPlace={byId[item.place_ids?.[0]]} onPress={() => applyTemplate(item)} />}
          />
          <AppText variant="caption" color="muted">
            Rute unggulan mitra selalu berlabel dan tidak otomatis berada di urutan teratas hasil pencarian.
          </AppText>
        </>
      ) : null}

      <SectionHeader title="Template publik" count={publicList.length} />
      <CategoryChips items={DAY_FILTERS} selected={days} onSelect={setDays} style={{ marginHorizontal: -gutter }} />
      {publicList.length ? (
        <View style={styles.grid}>
          {publicList.map((t) => (
            <View key={t.id} style={{ width: `${100 / numColumns}%`, padding: numColumns > 1 ? 6 : 0, paddingVertical: 6 }}>
              <ListRowCard place={byId[t.place_ids?.[0]]} title={templateTitle(t, byId)} meta={`${t.days} hari · ${t.place_ids?.length || 0} tempat`} onPress={() => applyTemplate(t)} />
            </View>
          ))}
        </View>
      ) : (
        <StateView compact empty emptyIcon="reader-outline" emptyTitle="Belum ada template" emptyText="Tandai itinerary selesai lalu bagikan agar tampil di sini." />
      )}
      {templateModal}
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hList: { gap: 12, paddingVertical: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  stops: { gap: 10 },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  num: { width: 28, height: 28, borderRadius: 14, backgroundColor: PALETTE.green50, borderWidth: 1, borderColor: COLORS.primaryTint, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
});
