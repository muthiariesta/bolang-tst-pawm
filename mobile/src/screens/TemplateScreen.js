import { useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import AppModal from '../components/AppModal';
import AppText from '../components/AppText';
import CategoryChips from '../components/CategoryChips';
import CustomInput from '../components/CustomInput';
import HeaderBar from '../components/HeaderBar';
import Icon from '../components/Icon';
import ListRowCard from '../components/ListRowCard';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import StateView from '../components/StateView';
import useApi from '../hooks/useApi';
import useResponsive from '../hooks/useResponsive';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { useToast } from '../context/ToastContext';
import { deleteTemplate, getPlaces, getTemplates } from '../services/ApiService';
import { templateFoods, templateTitle } from '../utils/itinerary';

// "Lewat Pasar Cihapit, Gedung Sate, Museum Geologi, dan 1 lainnya"
export function passesLabel(names = []) {
  const list = names.filter(Boolean);
  if (!list.length) return '';
  if (list.length <= 2) return `Lewat ${list.join(', ')}`;
  if (list.length === 3) return `Lewat ${list[0]}, ${list[1]}, dan ${list[2]}`;
  return `Lewat ${list.slice(0, 3).join(', ')}, dan ${list.length - 3} lainnya`;
}
import { ROUTES } from '../navigation/routes';
import { COLORS, PALETTE } from '../theme/colors';
import { MAX_WIDTH } from '../theme/layout';

const DAY_FILTERS = [
  { key: 'all', label: 'Semua' },
  { key: '1', label: '1 hari' },
  { key: '2', label: '2 hari' },
  { key: '3', label: '3+ hari' },
];

export default function TemplateScreen({ navigation }) {
  const { gutter, columns } = useResponsive();
  const numColumns = columns(1, 2, 3);
  const [days, setDays] = useState('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(null); // template yang sedang dilihat (modal Figma 25)
  const { isAdmin, withAuth } = useAuth(); // admin tidak memakai template, tapi boleh menghapusnya
  const dialog = useDialog();
  const toast = useToast();

  const { data, setData, loading, error, refreshing, refetch, reload } = useApi(() => getTemplates(), []);
  const { data: catalog } = useApi(() => getPlaces(), []);
  const byId = useMemo(() => Object.fromEntries((catalog?.items || []).map((p) => [p.id, p])), [catalog]);

  const all = useMemo(() => data || [], [data]);
  const namesOf = (t) => (t.places?.length ? t.places.map((p) => p.name) : (t.place_ids || []).map((id) => byId[id]?.name || null)).filter(Boolean);
  const publicList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all
      .filter((t) => days === 'all' || (days === '3' ? t.days >= 3 : t.days === Number(days)))
      .filter((t) => !q || namesOf(t).some((n) => n.toLowerCase().includes(q)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, days, query, byId]);

  const applyTemplate = (t) => setOpen(t);
  const startFromTemplate = (t) => {
    setOpen(null);
    navigation.navigate(ROUTES.BUAT_ITINERARY, { prefill: { place_ids: t.place_ids, days: t.days, title: templateTitle(t, byId), foods: templateFoods(t) } });
  };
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
  const openFoods = templateFoods(open);

  const templateModal = (
    <AppModal
      visible={!!open}
      onClose={() => setOpen(null)}
      tone="primary"
      title={open ? templateTitle(open, byId) : ''}
      highlight={open ? { strong: `${open.days} hari`, text: `${openStops.length} tempat${openFoods.length ? `, ${openFoods.length} kuliner` : ''}` } : null}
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
        {/* Tempat makan Bandung Xplore: jadwalnya dipilih ulang saat itinerary baru disusun */}
        {openFoods.map((f) => (
          <View key={`food-${f.id}`} style={styles.stop} testID={`template-food-${f.id}`}>
            <View style={[styles.num, styles.foodNum]}>
              <Icon name="restaurant-outline" size={14} color="accent" />
            </View>
            <View style={styles.flex}>
              <AppText variant="title" numberOfLines={1}>
                {f.name}
              </AppText>
              <AppText variant="caption" color="muted" numberOfLines={1}>
                {['Kuliner', f.cuisine].filter(Boolean).join(' · ')}
              </AppText>
            </View>
          </View>
        ))}
      </View>
    </AppModal>
  );

  if (loading && !data) {
    return (
      <View style={styles.root}>
        <HeaderBar large title="Template" />
        <StateView loading />
        {templateModal}
      </View>
    );
  }

  return (
    <Screen
      header={<HeaderBar large title="Template" />}
      maxWidth={MAX_WIDTH.list}
      refreshing={refreshing}
      onRefresh={refetch}
    >
      {error && !data ? <StateView error={error} onRetry={reload} /> : null}

      <CustomInput icon="search" rounded placeholder="Cari tempat yang ingin dilewati" value={query} onChangeText={setQuery} returnKeyType="search" clearButtonMode="while-editing" testID="search-template" />

      <SectionHeader title="Template publik" count={publicList.length} />
      <CategoryChips items={DAY_FILTERS} selected={days} onSelect={setDays} style={{ marginHorizontal: -gutter }} />
      {publicList.length ? (
        <View style={styles.grid}>
          {publicList.map((t) => (
            <View key={t.id} style={{ width: `${100 / numColumns}%`, padding: numColumns > 1 ? 6 : 0, paddingVertical: 6 }}>
              <ListRowCard
                place={byId[t.place_ids?.[0]]}
                title={templateTitle(t, byId)}
                subtitle={passesLabel(namesOf(t))}
                meta={`${t.days} hari, ${t.place_ids?.length || 0} tempat${t.meals?.length ? `, ${t.meals.length} kuliner` : ''}`}
                onPress={() => applyTemplate(t)}
                testID={`template-${t.id}`}
              />
            </View>
          ))}
        </View>
      ) : (
        query.trim() ? (
          <StateView compact empty emptyIcon="search-outline" emptyTitle="Template tidak ditemukan" emptyText="Belum ada template yang melewati tempat itu. Coba nama tempat lain." />
        ) : (
          <StateView compact empty emptyIcon="reader-outline" emptyTitle="Belum ada template" emptyText="Tandai itinerary selesai lalu bagikan agar tampil di sini." />
        )
      )}
      {templateModal}
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  stops: { gap: 10 },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  foodNum: { backgroundColor: COLORS.card, borderColor: COLORS.border },
  num: { width: 28, height: 28, borderRadius: 14, backgroundColor: PALETTE.green50, borderWidth: 1, borderColor: COLORS.primaryTint, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
});