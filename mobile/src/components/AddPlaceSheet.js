import { useMemo, useState } from 'react';
import { View, Modal, ScrollView, ActivityIndicator, StyleSheet } from 'react-native';
import AppText from './AppText';
import BottomSheet from './BottomSheet';
import CustomInput from './CustomInput';
import ListRowCard from './ListRowCard';
import StateView from './StateView';
import useApi from '../hooks/useApi';
import { getPlaces } from '../services/ApiService';
import { getCategoryLabel } from '../data/categories';
import { COLORS } from '../theme/colors';

// Lembar bawah "Tambah tempat" di Detail Rencana: cari tempat di Katalog Tempat lalu ketuk untuk menambah.
// Tempat yang sudah ada di itinerary tidak ditampilkan.
//   <AddPlaceSheet visible onClose={...} excludeIds={[...]} onPick={(place) => ...} busyId="curug-dago" />
export default function AddPlaceSheet({ visible, onClose, excludeIds = [], onPick, busyId }) {
  const [q, setQ] = useState('');
  const { data, loading, error, reload } = useApi(() => (visible ? getPlaces() : Promise.resolve(null)), [visible]);

  const items = useMemo(() => {
    const skip = new Set(excludeIds);
    const term = q.trim().toLowerCase();
    return (data?.items || [])
      .filter((p) => !skip.has(p.id))
      .filter((p) => !term || `${p.name} ${p.region_name || ''}`.toLowerCase().includes(term));
  }, [data, excludeIds, q]);

  const close = () => {
    setQ('');
    onClose?.();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <BottomSheet onClose={close}>
        <AppText variant="h3">Tambah tempat</AppText>
        <CustomInput icon="search" rounded placeholder="Cari di Katalog Tempat" value={q} onChangeText={setQ} autoCorrect={false} testID="add-place-search" />
        {loading && !data ? (
          <StateView compact loading />
        ) : error && !data ? (
          <StateView compact error={error} onRetry={reload} />
        ) : items.length ? (
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
            {items.map((p) => (
              <View key={p.id}>
                <ListRowCard
                  place={p}
                  title={p.name}
                  meta={[getCategoryLabel(p.category), p.region_name].filter(Boolean).join(' · ')}
                  metaIcon="location-outline"
                  onPress={busyId ? undefined : () => onPick?.(p)}
                  testID={`add-place-${p.id}`}
                />
                {busyId === p.id ? (
                  <View style={styles.busy}>
                    <ActivityIndicator color={COLORS.primary} />
                  </View>
                ) : null}
              </View>
            ))}
          </ScrollView>
        ) : (
          <StateView compact empty emptyIcon="search-outline" emptyTitle={q ? 'Tempat tidak ditemukan' : 'Semua tempat sudah ada di rencana'} emptyText={q ? 'Coba kata kunci lain.' : ''} />
        )}
      </BottomSheet>
    </Modal>
  );
}

const styles = StyleSheet.create({
  list: { maxHeight: 380 },
  listContent: { gap: 10, paddingBottom: 4 },
  busy: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.6)', borderRadius: 16 },
});
