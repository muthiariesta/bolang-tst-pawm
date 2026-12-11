import { useEffect, useMemo, useState } from 'react';
import { View, Modal, ScrollView, StyleSheet } from 'react-native';
import AgentCard from '../components/AgentCard';
import AppText from '../components/AppText';
import BottomSheet from '../components/BottomSheet';
import Button from '../components/Button';
import CustomInput from '../components/CustomInput';
import HeaderBar from '../components/HeaderBar';
import InfoNote from '../components/InfoNote';
import ListRowCard from '../components/ListRowCard';
import Screen from '../components/Screen';
import SelectField from '../components/SelectField';
import StateView from '../components/StateView';
import useApi from '../hooks/useApi';
import useForm from '../hooks/useForm';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { useToast } from '../context/ToastContext';
import { createOrder, getAgent, getItineraries, getItinerary } from '../services/ApiService';
import { formatWhatsapp } from '../data/agents';
import { dayHoursFromItinerary, estimateSentence, orderEstimate } from '../utils/agentOrder';
import { allStops, itineraryTitle } from '../utils/itinerary';
import { formatDateLong, toISODate } from '../utils/format';
import { validateOrder } from '../utils/validators';
import { notifyOrdersChanged } from '../utils/appEvents';
import { ROUTES } from '../navigation/routes';
import { backToItinerary } from '../navigation/itineraryNav';
import { MAX_WIDTH } from '../theme/layout';

const digits = (t) => String(t ?? '').replace(/\D/g, '');
const planLabel = (it) => `${itineraryTitle(it)}, ${it.days} hari`;

export default function PesanAgenScreen({ navigation, route }) {
  const { agentId, agent: initialAgent, itineraryId: initialItinerary } = route.params || {};
  const { user, withAuth } = useAuth();
  const dialog = useDialog();
  const toast = useToast();
  const [picking, setPicking] = useState(false);
  const [sending, setSending] = useState(false);

  const agentReq = useApi(() => (initialAgent ? Promise.resolve(initialAgent) : getAgent(agentId)), [agentId], { initialData: initialAgent || null });
  const agent = agentReq.data;
  const today = toISODate();
  const plans = useApi(async () => {
    const list = ((await withAuth(getItineraries)) || []).filter((it) => !it.start_date || it.start_date >= today);
    return Promise.all(list.map(async (it) => (it.day_plans ? it : { ...it, ...((await withAuth(getItinerary, it.id).catch(() => null)) || {}) })));
  }, []);
  const upcoming = plans.data || [];

  const { values, errors, handleChange, setValue, handleSubmit } = useForm(
    {
      itineraryId: initialItinerary || null,
      people: '2',
      pickupTime: '07.30',
      pickupPoint: '',
      whatsapp: formatWhatsapp(user?.whatsapp || user?.phone),
      note: '',
    },
    validateOrder,
  );

  // Tanpa rencana dari layar sebelumnya → pakai rencana terdekat
  useEffect(() => {
    if (!values.itineraryId && upcoming.length) setValue('itineraryId', upcoming[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upcoming.length]);

  const planReq = useApi(() => (values.itineraryId ? withAuth(getItinerary, values.itineraryId) : Promise.resolve(null)), [values.itineraryId]);
  const plan = planReq.data;
  const dayHours = useMemo(() => (plan ? dayHoursFromItinerary(plan) : []), [plan]);
  const estimate = useMemo(() => (agent ? orderEstimate(agent, dayHours) : null), [agent, dayHours]);

  // Titik jemput bawaan: titik awal rencana bila punya nama
  useEffect(() => {
    if (plan?.start_point?.label && !values.pickupPoint) setValue('pickupPoint', plan.start_point.label);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.id]);

  const send = async (v) => {
    if (!plan || !agent) return;
    if (agent.services.includes('transportasi') && agent.groupSize && Number(v.people) > agent.groupSize) {
      dialog.alert('Peserta melebihi kapasitas', `Kendaraan ${agent.name} muat ${agent.groupSize} orang. Kurangi jumlah peserta atau pilih agen lain.`, undefined, { tone: 'danger', label: 'Kapasitas', icon: 'people-outline' });
      return;
    }
    setSending(true);
    try {
      await withAuth(createOrder, {
        agent_id: agent.id,
        itinerary_id: plan.id,
        people: Number(v.people),
        pickup_time: v.pickupTime.trim().replace('.', ':'),
        pickup_point: v.pickupPoint.trim(),
        whatsapp: v.whatsapp.trim(),
        note: v.note.trim(),
      });
      notifyOrdersChanged();
      toast.show({ tone: 'success', message: 'Pesanan terkirim', detail: `${agent.name} menjawab paling lama 24 jam` });
      // Kembali ke Detail Rencana tanpa menumpuk Pilih Agen & Formulir Pesanan di belakangnya
      backToItinerary(navigation, plan);
    } catch (e) {
      dialog.alert('Pesanan belum terkirim', e.message, undefined, { tone: 'danger', label: 'Gagal', icon: 'alert-circle-outline' });
    } finally {
      setSending(false);
    }
  };

  const header = <HeaderBar title="Pesan jasa agen" onBack={() => navigation.goBack()} />;

  if (!agent || (plans.loading && !plans.data)) {
    return (
      <Screen header={header}>
        <StateView loading={agentReq.loading || plans.loading} error={agentReq.error || plans.error} onRetry={agentReq.error ? agentReq.reload : plans.reload} />
      </Screen>
    );
  }

  if (!upcoming.length && !values.itineraryId) {
    return (
      <Screen header={header}>
        <StateView
          empty
          emptyIcon="calendar-outline"
          emptyTitle="Susun rencana dulu"
          emptyText="Pesanan agen melekat pada rencana perjalanan. Susun rencanamu, lalu pesan agen dari Detail Rencana."
          emptyAction={<Button title="Buat itinerary" onPress={() => navigation.navigate(ROUTES.BUAT_ITINERARY)} />}
        />
      </Screen>
    );
  }

  return (
    <View style={styles.root}>
      <Screen keyboard maxWidth={MAX_WIDTH.form} gap={14} header={header} footer={<Button title="Kirim pesanan" onPress={handleSubmit(send)} loading={sending} disabled={!plan} testID="btn-send-order" />}>
        <AgentCard agent={agent} estimate={dayHours.length ? estimate : null} highlighted testID="order-agent" />

        <SelectField label="Rencana perjalanan" value={plan ? planLabel(plan) : planReq.loading ? 'Memuat rencana…' : ''} placeholder="Pilih rencana" onPress={() => setPicking(true)} error={errors.itineraryId} testID="field-plan" />
        <SelectField label="Tanggal berangkat" value={plan ? `${formatDateLong(plan.start_date)} ${plan.start_date.slice(0, 4)}` : '–'} />

        <View style={styles.row}>
          <CustomInput style={styles.flex} label="Jumlah peserta" value={values.people} onChangeText={(t) => setValue('people', digits(t))} error={errors.people} keyboardType="number-pad" maxLength={2} testID="input-people" />
          <CustomInput style={styles.flex} label="Jam jemput" placeholder="07.30" value={values.pickupTime} onChangeText={handleChange('pickupTime')} error={errors.pickupTime} keyboardType="numbers-and-punctuation" maxLength={5} testID="input-pickup-time" />
        </View>
        <CustomInput label="Titik jemput" placeholder="mis. Stasiun Bandung, pintu selatan" value={values.pickupPoint} onChangeText={handleChange('pickupPoint')} error={errors.pickupPoint} testID="input-pickup-point" />
        <CustomInput
          label="Nomor WhatsApp kamu"
          placeholder="0812-3456-7890"
          value={values.whatsapp}
          onChangeText={handleChange('whatsapp')}
          error={errors.whatsapp}
          hint="Nomor ini baru terlihat oleh agen setelah pesanan diterima."
          keyboardType="phone-pad"
          maxLength={18}
          testID="input-whatsapp"
        />
        <CustomInput label="Catatan untuk agen (opsional)" placeholder="mis. ada 1 orang tua, mohon jalan santai" value={values.note} onChangeText={handleChange('note')} error={errors.note} multiline maxLength={300} testID="input-note" />

        {estimate && dayHours.length ? (
          <InfoNote tone="green" icon="shield-checkmark-outline">
            {`Perkiraan biaya: ${estimateSentence(estimate)} Harga final disepakati dengan agen.`}
          </InfoNote>
        ) : null}
        <InfoNote tone="green" icon="shield-checkmark-outline">
          Pembayaran langsung ke agen setelah pesanan diterima. Bolang tidak memungut biaya dari wisatawan.
        </InfoNote>
      </Screen>

      <Modal visible={picking} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setPicking(false)}>
        <BottomSheet onClose={() => setPicking(false)}>
          <AppText variant="h3">Pilih rencana perjalanan</AppText>
          <ScrollView style={styles.sheetList} contentContainerStyle={styles.list}>
            {upcoming.map((it) => (
              <ListRowCard
                key={it.id}
                place={allStops(it)[0]?.place_snapshot}
                title={itineraryTitle(it)}
                meta={`${formatDateLong(it.start_date)} · ${it.days} hari`}
                metaIcon="calendar-outline"
                status={it.id === values.itineraryId ? { label: 'Dipilih', tone: 'green' } : null}
                onPress={() => {
                  setValue('itineraryId', it.id);
                  setPicking(false);
                }}
                testID={`plan-${it.id}`}
              />
            ))}
          </ScrollView>
        </BottomSheet>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  flex: { flex: 1 },
  sheetList: { maxHeight: 420 },
  list: { gap: 10, paddingBottom: 4 },
});