import { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import AppText from '../components/AppText';
import HeaderBar from '../components/HeaderBar';
import InfoNote from '../components/InfoNote';
import LineTabs from '../components/LineTabs';
import OrderCard from '../components/OrderCard';
import ReasonDialog from '../components/ReasonDialog';
import Screen from '../components/Screen';
import StateView from '../components/StateView';
import useApi from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { acceptOrder, getAgentOrders, rejectOrder } from '../services/ApiService';
import { ORDER_REJECT_REASONS } from '../utils/agentOrder';
import { notifyOrdersChanged, onOrdersChanged } from '../utils/appEvents';
import { ROUTES } from '../navigation/routes';
import { MAX_WIDTH } from '../theme/layout';

export default function AgenPesananScreen({ navigation }) {
  const { withAuth } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('menunggu');
  const [rejecting, setRejecting] = useState(null);
  const [busy, setBusy] = useState(null);
  const { data, loading, error, refreshing, refetch, reload } = useApi(() => withAuth(getAgentOrders), []);
  useEffect(() => onOrdersChanged(() => refetch()), [refetch]);
  useEffect(() => navigation.addListener?.('focus', () => refetch()), [navigation, refetch]);

  const all = data || [];
  const waiting = all.filter((o) => o.status === 'menunggu');
  const accepted = all.filter((o) => o.status === 'diterima');
  const list = tab === 'menunggu' ? waiting : accepted;
  const open = (o) => navigation.navigate(ROUTES.AGEN_DETAIL_PESANAN, { id: o.id, order: o });

  const accept = async (o) => {
    setBusy(`${o.id}:accept`);
    try {
      await withAuth(acceptOrder, o.id);
      notifyOrdersChanged();
      toast.show({ tone: 'success', message: 'Pesanan diterima', detail: `WhatsApp ${o.traveler?.name || 'wisatawan'} kini terlihat di detail pesanan` });
    } catch (e) {
      toast.show({ tone: 'error', message: 'Gagal menerima pesanan', detail: e.message });
    } finally {
      setBusy(null);
    }
  };

  const reject = async (reason) => {
    const o = rejecting;
    setBusy(`${o.id}:reject`);
    try {
      await withAuth(rejectOrder, o.id, reason);
      setRejecting(null);
      notifyOrdersChanged();
      toast.show({ tone: 'remove', message: 'Pesanan ditolak', detail: 'Alasanmu tampil di layar wisatawan' });
    } catch (e) {
      setRejecting(null);
      toast.show({ tone: 'error', message: 'Gagal menolak pesanan', detail: e.message });
    } finally {
      setBusy(null);
    }
  };

  const tabs = [
    { key: 'menunggu', label: `Menunggu (${waiting.length})` },
    { key: 'diterima', label: `Diterima (${accepted.length})` },
  ];

  return (
    <View style={styles.root}>
      <Screen header={<HeaderBar large title="Pesanan masuk" />} maxWidth={MAX_WIDTH.form} gap={14} refreshing={refreshing} onRefresh={refetch}>
        <LineTabs items={tabs} value={tab} onChange={setTab} />
        <InfoNote tone="green" icon="shield-checkmark-outline">
          Jawab pesanan paling lama 24 jam. Nomor WhatsApp wisatawan terlihat setelah kamu menerima pesanan.
        </InfoNote>
        {loading && !data ? (
          <StateView compact loading />
        ) : error && !data ? (
          <StateView compact error={error} onRetry={reload} />
        ) : list.length ? (
          <>
            <AppText variant="label" color="muted">
              {tab === 'menunggu' ? `${list.length} pesanan menunggu jawabanmu` : `${list.length} pesanan akan berangkat`}
            </AppText>
            {list.map((o, i) => (
              <OrderCard
                key={o.id}
                order={o}
                onPress={open}
                highlighted={tab === 'menunggu' && i === 0}
                actions={
                  o.status === 'menunggu'
                    ? [
                        { title: 'Tolak', tone: 'danger', onPress: () => setRejecting(o), disabled: Boolean(busy), testID: `order-${o.id}-reject` },
                        { title: 'Terima', icon: 'checkmark', onPress: () => accept(o), loading: busy === `${o.id}:accept`, disabled: Boolean(busy), testID: `order-${o.id}-accept` },
                      ]
                    : null
                }
              />
            ))}
          </>
        ) : (
          <StateView
            compact
            empty
            emptyIcon="file-tray-outline"
            emptyTitle={tab === 'menunggu' ? 'Belum ada pesanan baru' : 'Belum ada pesanan diterima'}
            emptyText={tab === 'menunggu' ? 'Pesanan dari wisatawan muncul di sini. Tarik ke bawah untuk memuat ulang.' : 'Pesanan yang kamu terima tampil di sini sampai perjalanannya selesai.'}
          />
        )}
      </Screen>
      <ReasonDialog
        visible={Boolean(rejecting)}
        title="Tolak pesanan ini?"
        text="Pilih alasan. Wisatawan akan melihat alasan ini dan bisa memilih agen lain."
        reasons={ORDER_REJECT_REASONS}
        confirmLabel="Tolak pesanan"
        loading={Boolean(rejecting) && busy === `${rejecting?.id}:reject`}
        onConfirm={reject}
        onClose={() => setRejecting(null)}
        testID="reject-order"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
