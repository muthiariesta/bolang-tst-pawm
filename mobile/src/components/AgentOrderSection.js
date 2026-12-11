import { useEffect, useState } from 'react';
import { View, Linking, StyleSheet } from 'react-native';
import AgentCard from './AgentCard';
import AgentOfferCard from './AgentOfferCard';
import InfoNote from './InfoNote';
import SectionHeader from './SectionHeader';
import useApi from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { useToast } from '../context/ToastContext';
import { cancelOrder, getAgents, getMyOrders } from '../services/ApiService';
import { toAgent } from '../data/agents';
import { activeOrderFor, orderStatus, paymentLabel } from '../utils/agentOrder';
import { formatRupiah } from '../utils/format';
import { notifyOrdersChanged, onOrdersChanged } from '../utils/appEvents';
import { ROUTES } from '../navigation/routes';

export default function AgentOrderSection({ itinerary, navigation }) {
  const { withAuth, isAdmin } = useAuth();
  const dialog = useDialog();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const orders = useApi(() => withAuth(getMyOrders, { itinerary_id: itinerary.id }), [itinerary.id]);
  const order = activeOrderFor(orders.data || [], itinerary.id);
  const offers = useApi(() => (order || orders.loading ? Promise.resolve(null) : getAgents()), [Boolean(order), orders.loading]);

  const { refetch } = orders;
  useEffect(() => onOrdersChanged(() => refetch()), [refetch]);

  const openAgents = () => navigation.navigate(ROUTES.PILIH_AGEN, { itineraryId: itinerary.id, startDate: itinerary.start_date, days: itinerary.days });

  if (isAdmin) return null; // admin tidak memesan agen
  if (orders.loading && !orders.data) return null;
  // Gagal memuat pesanan (mis. endpoint belum ada di server): bagian ini disembunyikan, rencana tetap tampil
  if (orders.error && !orders.data) return null;

  if (!order) {
    const list = offers.data || [];
    if (!list.length) return null;
    const cheapest = Math.min(...list.map((a) => a.ratePerHour).filter((r) => r > 0));
    return (
      <View style={styles.section}>
        <SectionHeader title="Jasa agen" meta="Opsional" />
        <AgentOfferCard
          title="Butuh pemandu & transportasi?"
          text={`${list.length} agen mitra, tarif mulai ${formatRupiah(cheapest)}/jam`}
          onPress={openAgents}
          testID="agent-offer"
        />
      </View>
    );
  }

  const agent = toAgent(order.agent);
  const status = orderStatus(order.status);
  const accepted = order.status === 'diterima' || order.status === 'selesai';
  const pay = order.payment || {};
  const amount = accepted && pay.agreed_price != null ? pay.agreed_price : order.estimate?.total;

  const confirmCancel = () =>
    dialog.alert('Batalkan pesanan?', `Pesanan ke ${agent.name} dibatalkan. Rencanamu tetap tersimpan dan kamu bisa memesan agen lain.`, [
      { text: 'Tidak', style: 'cancel' },
      {
        text: 'Batalkan pesanan',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await withAuth(cancelOrder, order.id);
            notifyOrdersChanged();
            toast.show({ tone: 'remove', message: 'Pesanan dibatalkan', detail: agent.name });
          } catch (e) {
            toast.show({ tone: 'error', message: 'Gagal membatalkan', detail: e.message });
          } finally {
            setBusy(false);
          }
        },
      },
    ], { tone: 'danger' });

  const contact = () => {
    if (agent.whatsapp) Linking.openURL(`https://wa.me/${agent.whatsapp}`).catch(() => {});
  };

  const payText =
    pay.status === 'lunas'
      ? `Lunas ${formatRupiah(pay.amount_received || amount)}`
      : pay.status === 'dp'
        ? `DP ${formatRupiah(pay.amount_received)} sudah diterima agen`
        : paymentLabel(pay.status);

  let note = null;
  let actions = [];
  if (order.status === 'menunggu') {
    note = <InfoNote tone="green" icon="shield-checkmark-outline">Pesanan terkirim. Agen menjawab paling lama 24 jam. Kamu akan dapat notifikasi.</InfoNote>;
    actions = [{ title: 'Batalkan pesanan', tone: 'ghost', onPress: confirmCancel, loading: busy, testID: 'btn-cancel-order' }];
  } else if (order.status === 'diterima') {
    note = (
      <InfoNote tone="green" icon="shield-checkmark-outline">
        {`${agent.name} menerima pesananmu. Pembayaran langsung ke agen. Status saat ini: ${payText}.${pay.note ? ` Catatan agen: ${pay.note}.` : ''}`}
      </InfoNote>
    );
    actions = [
      { title: 'Batalkan', tone: 'ghost', onPress: confirmCancel, loading: busy, testID: 'btn-cancel-order' },
      { title: 'Hubungi agen', icon: 'chatbubble-outline', onPress: contact, disabled: !agent.whatsapp, testID: 'btn-contact-order' },
    ];
  } else if (order.status === 'ditolak') {
    note = <InfoNote tone="red" icon="shield-outline">{`Alasan agen: ${String(order.reason || 'tidak disebutkan').replace(/^\w/, (c) => c.toLowerCase())}. Rencanamu tetap tersimpan.`}</InfoNote>;
    actions = [{ title: 'Pilih agen lain', onPress: openAgents, testID: 'btn-other-agent' }];
  } else if (order.status === 'selesai') {
    note = <InfoNote tone="green" icon="checkmark-circle-outline">{`Perjalanan bersama ${agent.name} selesai. Status pembayaran: ${payText}.`}</InfoNote>;
  }

  return (
    <View style={styles.section}>
      <SectionHeader title="Jasa agen" />
      <AgentCard
        agent={agent}
        amount={amount}
        hours={order.estimate?.hours}
        amountLabel={accepted ? 'Harga disepakati' : 'Perkiraan'}
        badge={{ label: status.label, tone: status.tone }}
        highlighted
        actions={actions}
        testID="agent-order"
      >
        {note}
      </AgentCard>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
});
