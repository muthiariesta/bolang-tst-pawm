import { useEffect, useState } from 'react';
import { View, Linking, Pressable, StyleSheet } from 'react-native';
import AppText from '../components/AppText';
import CardActions from '../components/CardActions';
import CategoryChips from '../components/CategoryChips';
import CustomInput from '../components/CustomInput';
import FieldTile from '../components/FieldTile';
import HeaderBar from '../components/HeaderBar';
import HeroCard from '../components/HeroCard';
import InfoNote from '../components/InfoNote';
import ReasonDialog from '../components/ReasonDialog';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import SelectedPlaceRow from '../components/SelectedPlaceRow';
import StateView from '../components/StateView';
import useApi from '../hooks/useApi';
import useForm from '../hooks/useForm';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { useToast } from '../context/ToastContext';
import { acceptOrder, completeOrder, getAgentOrder, rejectOrder, updateOrderPayment } from '../services/ApiService';
import { getFoodImage } from '../data/placeImages';
import { formatWhatsapp } from '../data/agents';
import { formatClockDot, formatHours, ORDER_REJECT_REASONS, orderStops, orderTitle, PAYMENT_STATUS, paymentLabel } from '../utils/agentOrder';
import { formatDateWithYear, formatRupiah } from '../utils/format';
import { validatePayment } from '../utils/validators';
import { notifyOrdersChanged } from '../utils/appEvents';
import { COLORS } from '../theme/colors';
import { MAX_WIDTH } from '../theme/layout';

const digits = (t) => String(t ?? '').replace(/\D/g, '');
const dateOnly = (iso) => formatDateWithYear(iso).replace(/^\w+, /, '');

function hoursLeft(order) {
  const t = Date.parse(order?.respond_before || '');
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.ceil((t - Date.now()) / 3600000));
}

export default function AgenDetailPesananScreen({ navigation, route }) {
  const { id, order: initial } = route.params || {};
  const { withAuth } = useAuth();
  const dialog = useDialog();
  const toast = useToast();
  const { data: order, setData, loading, error, reload } = useApi(() => withAuth(getAgentOrder, id), [id], { initialData: initial || null });
  const [busy, setBusy] = useState(null);
  const [rejecting, setRejecting] = useState(false);
  const [editingPay, setEditingPay] = useState(false);

  const pay = order?.payment || {};
  const form = useForm({ agreedPrice: '', status: 'belum', received: '', note: '' }, validatePayment);
  const { reset } = form;
  useEffect(() => {
    if (!editingPay || !order) return;
    reset({
      agreedPrice: String(pay.agreed_price ?? order.estimate?.total ?? ''),
      status: pay.status || 'belum',
      received: pay.amount_received ? String(pay.amount_received) : '',
      note: pay.note || '',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingPay]);

  const header = <HeaderBar title="Detail pesanan" onBack={() => navigation.goBack()} />;
  if (!order) {
    return (
      <Screen header={header}>
        <StateView loading={loading} error={error} onRetry={reload} />
      </Screen>
    );
  }

  const it = order.itinerary || {};
  const { places, meals } = orderStops(order);
  const accepted = order.status === 'diterima' || order.status === 'selesai';
  const whatsapp = order.traveler?.whatsapp;
  const left = hoursLeft(order);
  const subtitle =
    order.status === 'menunggu'
      ? `Menunggu jawabanmu${left != null ? `, sisa ${left} jam` : ''}`
      : order.status === 'diterima'
        ? `Sudah kamu terima. Berangkat ${dateOnly(order.start_date || it.start_date)}`
        : order.status === 'selesai'
          ? 'Perjalanan selesai'
          : `Kamu tolak: ${order.reason || '-'}`;

  const act = async (key, fn, message) => {
    setBusy(key);
    try {
      const next = await fn();
      if (next) setData(next);
      notifyOrdersChanged();
      if (message) toast.show(message);
      return true;
    } catch (e) {
      dialog.alert('Gagal', e.message, undefined, { tone: 'danger', label: 'Gagal', icon: 'alert-circle-outline' });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const accept = () => act('accept', () => withAuth(acceptOrder, order.id), { tone: 'success', message: 'Pesanan diterima', detail: 'Hubungi wisatawan untuk memastikan titik jemput' });
  const reject = async (reason) => {
    const ok = await act('reject', () => withAuth(rejectOrder, order.id, reason), { tone: 'remove', message: 'Pesanan ditolak', detail: 'Alasanmu tampil di layar wisatawan' });
    setRejecting(false);
    if (ok) navigation.goBack();
  };
  const finish = () =>
    dialog.alert('Tandai pesanan selesai?', 'Lakukan setelah perjalanan berakhir. Pesanan pindah ke Riwayat.', [
      { text: 'Batal', style: 'cancel' },
      { text: 'Tandai selesai', onPress: () => act('finish', () => withAuth(completeOrder, order.id), { tone: 'success', message: 'Pesanan selesai', detail: 'Pindah ke Riwayat' }) },
    ], { tone: 'primary', label: 'Pesanan', icon: 'checkmark-circle-outline' });
  const contact = () => whatsapp && Linking.openURL(`https://wa.me/${String(whatsapp).replace(/\D/g, '').replace(/^0/, '62')}`).catch(() => {});
  const savePayment = form.handleSubmit(async (v) => {
    const ok = await act('pay', () =>
      withAuth(updateOrderPayment, order.id, {
        agreed_price: Number(v.agreedPrice),
        status: v.status,
        amount_received: v.status === 'belum' ? 0 : Number(v.received || 0),
        note: v.note.trim(),
      }),
      { tone: 'success', message: 'Pembayaran disimpan', detail: 'Catatan ini juga terlihat oleh wisatawan' },
    );
    if (ok) setEditingPay(false);
  });

  const footer =
    order.status === 'menunggu' ? (
      <CardActions
        actions={[
          { title: 'Tolak', tone: 'danger', onPress: () => setRejecting(true), disabled: Boolean(busy), testID: 'btn-reject-order' },
          { title: 'Terima pesanan', icon: 'checkmark', onPress: accept, loading: busy === 'accept', disabled: Boolean(busy), testID: 'btn-accept-order' },
        ]}
      />
    ) : order.status === 'diterima' ? (
      <CardActions
        actions={[
          { title: 'Hubungi', icon: 'chatbubble-outline', tone: 'ghost', onPress: contact, disabled: !whatsapp, testID: 'btn-contact-traveler' },
          { title: 'Tandai selesai', onPress: finish, loading: busy === 'finish', disabled: Boolean(busy) || editingPay, testID: 'btn-finish-order' },
        ]}
      />
    ) : null;

  const v = form.values;
  return (
    <View style={styles.root}>
      <Screen keyboard maxWidth={MAX_WIDTH.form} gap={14} header={header} footer={footer}>
        <HeroCard place={places[0]} eyebrow={`Pesanan dari ${order.traveler?.name || 'wisatawan'}`} title={orderTitle(order)} subtitle={subtitle} height={104} />

        <FieldTile icon="location-outline" label="Titik jemput" value={order.pickup_point || '-'} />
        <View style={styles.row}>
          <FieldTile style={styles.flex} icon="calendar-outline" label="Tanggal" value={dateOnly(order.start_date || it.start_date)} />
          <FieldTile style={styles.flex} icon="time-outline" label="Durasi" value={`${it.days || 1} hari`} />
        </View>
        <View style={styles.row}>
          <FieldTile style={styles.flex} icon="people-outline" label="Peserta" value={`${order.people || 1} orang`} />
          <FieldTile style={styles.flex} icon="time-outline" label="Jam jemput" value={formatClockDot(order.pickup_time)} />
        </View>

        <SectionHeader title="Tempat terpilih" meta={`${places.length} tempat`} />
        <View>
          {places.map((p, i) => (
            <SelectedPlaceRow key={p.id || i} place={p} index={i} isLast={i === places.length - 1} />
          ))}
        </View>
        {meals.length ? (
          <>
            <SectionHeader title="Tempat makan" />
            <View>
              {meals.map((m, i) => (
                <SelectedPlaceRow
                  key={m.id || i}
                  place={m}
                  index={i}
                  isLast={i === meals.length - 1}
                  imageSource={getFoodImage(m)}
                  dotColor={COLORS.warning}
                  meta={[m.cuisine || 'Kuliner', m.halal ? 'Halal' : null].filter(Boolean).join(' · ')}
                />
              ))}
            </View>
          </>
        ) : null}

        <SectionHeader title="Catatan wisatawan" />
        {order.note ? <InfoNote tone="green" icon="shield-checkmark-outline">{order.note}</InfoNote> : null}
        <InfoNote tone="green" icon="shield-checkmark-outline">
          {`Perkiraan biaya: ${formatHours(order.estimate?.hours)} jam × ${formatRupiah(order.estimate?.rate)} = ${formatRupiah(order.estimate?.total)}. Harga final disepakati dengan wisatawan lewat WhatsApp.`}
        </InfoNote>
        {accepted && whatsapp ? (
          <InfoNote tone="green" icon="logo-whatsapp">
            {`WhatsApp wisatawan: ${formatWhatsapp(whatsapp)}. Hubungi untuk memastikan titik jemput dan pembayaran.`}
          </InfoNote>
        ) : order.status === 'menunggu' ? (
          <InfoNote tone="amber" icon="shield-checkmark-outline">Nomor WhatsApp wisatawan terlihat setelah kamu menerima pesanan.</InfoNote>
        ) : null}

        {accepted ? (
          <View style={styles.section} testID="payment">
            <View style={styles.payHead}>
              <AppText variant="h3" style={styles.flex}>
                Pembayaran
              </AppText>
              {editingPay ? (
                <>
                  <Pressable onPress={() => setEditingPay(false)} hitSlop={8} accessibilityRole="button" testID="btn-pay-cancel">
                    <AppText variant="label" color="muted">
                      Batal
                    </AppText>
                  </Pressable>
                  <Pressable onPress={savePayment} hitSlop={8} accessibilityRole="button" disabled={busy === 'pay'} testID="btn-pay-save">
                    <AppText variant="label" color="primaryDark">
                      {busy === 'pay' ? 'Menyimpan…' : 'Simpan'}
                    </AppText>
                  </Pressable>
                </>
              ) : order.status === 'diterima' ? (
                <Pressable onPress={() => setEditingPay(true)} hitSlop={8} accessibilityRole="button" testID="btn-pay-edit">
                  <AppText variant="label" color="primaryDark">
                    Edit
                  </AppText>
                </Pressable>
              ) : null}
            </View>
            {editingPay ? (
              <>
                <CustomInput label="Harga disepakati" value={v.agreedPrice ? formatRupiah(v.agreedPrice) : ''} onChangeText={(t) => form.setValue('agreedPrice', digits(t))} error={form.errors.agreedPrice} keyboardType="number-pad" testID="input-agreed-price" />
                <View style={styles.block}>
                  <AppText variant="label" color="textSecondary">
                    Status pembayaran
                  </AppText>
                  <CategoryChips wrap padded={false} items={PAYMENT_STATUS} selected={v.status} onSelect={(k) => form.setValue('status', k)} />
                </View>
                <CustomInput
                  label="Jumlah sudah diterima"
                  value={v.received ? formatRupiah(v.received) : ''}
                  placeholder="Rp0"
                  onChangeText={(t) => form.setValue('received', digits(t))}
                  error={form.errors.received}
                  editable={v.status !== 'belum'}
                  keyboardType="number-pad"
                  testID="input-received"
                />
                <CustomInput label="Catatan (opsional)" placeholder="mis. DP lewat transfer, 10 Des" value={v.note} onChangeText={form.handleChange('note')} maxLength={120} testID="input-pay-note" />
              </>
            ) : (
              <>
                <FieldTile icon="wallet-outline" label="Harga disepakati" value={formatRupiah(pay.agreed_price ?? order.estimate?.total)} />
                <View style={styles.row}>
                  <FieldTile style={styles.flex} icon="checkmark-circle-outline" label="Status" value={paymentLabel(pay.status)} />
                  <FieldTile style={styles.flex} icon="cash-outline" label="Sudah diterima" value={formatRupiah(pay.amount_received || 0)} />
                </View>
                {pay.note ? <InfoNote tone="neutral" icon="document-text-outline">{pay.note}</InfoNote> : null}
              </>
            )}
            <AppText variant="caption" color="muted">
              Pembayaran dilakukan langsung ke agen di luar aplikasi.
            </AppText>
          </View>
        ) : null}
      </Screen>

      <ReasonDialog
        visible={rejecting}
        title="Tolak pesanan ini?"
        text="Pilih alasan. Wisatawan akan melihat alasan ini dan bisa memilih agen lain."
        reasons={ORDER_REJECT_REASONS}
        confirmLabel="Tolak pesanan"
        loading={busy === 'reject'}
        onConfirm={reject}
        onClose={() => setRejecting(false)}
        testID="reject-order"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  flex: { flex: 1 },
  section: { gap: 12 },
  payHead: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  block: { gap: 8 },
});
