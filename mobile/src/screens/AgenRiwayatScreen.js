import { useEffect, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import AppText from '../components/AppText';
import HeaderBar from '../components/HeaderBar';
import LineTabs from '../components/LineTabs';
import OrderCard from '../components/OrderCard';
import Screen from '../components/Screen';
import StateView from '../components/StateView';
import useApi from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { getAgentOrders } from '../services/ApiService';
import { onOrdersChanged } from '../utils/appEvents';
import { ROUTES } from '../navigation/routes';
import { MAX_WIDTH } from '../theme/layout';

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const monthOf = (o) => {
  const d = String(o.start_date || o.itinerary?.start_date || o.created_at || '');
  const [y, m] = d.split('-').map(Number);
  return y && m ? `${BULAN[m - 1]} ${y}` : 'Lainnya';
};

export default function AgenRiwayatScreen({ navigation }) {
  const { withAuth } = useAuth();
  const [tab, setTab] = useState('selesai');
  const { data, loading, error, refreshing, refetch, reload } = useApi(() => withAuth(getAgentOrders, { status: 'riwayat' }), []);
  useEffect(() => onOrdersChanged(() => refetch()), [refetch]);
  useEffect(() => navigation.addListener?.('focus', () => refetch()), [navigation, refetch]);

  const all = data || [];
  const done = all.filter((o) => o.status === 'selesai');
  const rejected = all.filter((o) => o.status === 'ditolak');
  const list = tab === 'selesai' ? done : rejected;
  const groups = useMemo(() => {
    const sorted = [...list].sort((a, b) => String(b.start_date || '').localeCompare(String(a.start_date || '')));
    return sorted.reduce((acc, o) => {
      const key = monthOf(o);
      const g = acc.find((x) => x.key === key);
      if (g) g.items.push(o);
      else acc.push({ key, items: [o] });
      return acc;
    }, []);
  }, [list]);

  const tabs = [
    { key: 'selesai', label: `Selesai (${done.length})` },
    { key: 'ditolak', label: `Ditolak (${rejected.length})` },
  ];

  return (
    <Screen header={<HeaderBar large title="Riwayat" />} maxWidth={MAX_WIDTH.form} gap={14} refreshing={refreshing} onRefresh={refetch}>
      <LineTabs items={tabs} value={tab} onChange={setTab} />
      {loading && !data ? (
        <StateView compact loading />
      ) : error && !data ? (
        <StateView compact error={error} onRetry={reload} />
      ) : groups.length ? (
        groups.map((g) => (
          <View key={g.key} style={styles.group}>
            <AppText variant="label" color="muted">
              {g.key}
            </AppText>
            {g.items.map((o) => (
              <OrderCard key={o.id} order={o} onPress={() => navigation.navigate(ROUTES.AGEN_DETAIL_PESANAN, { id: o.id, order: o })} />
            ))}
          </View>
        ))
      ) : (
        <StateView
          compact
          empty
          emptyIcon="time-outline"
          emptyTitle={tab === 'selesai' ? 'Belum ada pesanan selesai' : 'Belum ada pesanan ditolak'}
          emptyText={tab === 'selesai' ? 'Tandai pesanan selesai setelah perjalanan, lalu pesanan pindah ke sini.' : 'Pesanan yang kamu tolak tampil di sini beserta alasannya.'}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: 12 },
});
