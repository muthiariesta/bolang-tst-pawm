import { useEffect, useMemo, useState } from 'react';
import { View, Modal, StyleSheet } from 'react-native';
import AgentOfferCard from '../components/AgentOfferCard';
import AppText from '../components/AppText';
import BottomSheet from '../components/BottomSheet';
import Button from '../components/Button';
import CategoryChips from '../components/CategoryChips';
import DashedButton from '../components/DashedButton';
import CalendarModal from '../components/CalendarModal';
import FieldTile from '../components/FieldTile';
import FillMeter from '../components/FillMeter';
import HeaderBar from '../components/HeaderBar';
import HeroCard from '../components/HeroCard';
import PlaceSearchInput from '../components/PlaceSearchInput';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import SelectedPlaceRow from '../components/SelectedPlaceRow';
import Stepper from '../components/Stepper';
import useApi from '../hooks/useApi';
import useForm from '../hooks/useForm';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../context/PlanContext';
import { useToast, planToast } from '../context/ToastContext';
import { useDialog } from '../context/DialogContext';
import { getAgent, getAgents, getPlaces } from '../services/ApiService';
import { getFoodImage } from '../data/placeImages';
import { pricePerPerson } from '../data/agents';
import { RULES, START_POINTS, TRAVEL_MODES } from '../data/constants';
import { addDays, formatDateWithYear, formatRupiah, toISODate } from '../utils/format';
import { validateItinerary } from '../utils/validators';
import { estimatePlan, fillStatus, titleFromNames } from '../utils/itinerary';
import { ROUTES } from '../navigation/routes';

// Figma 20 · Buat Itinerary — Timeline (US-02)
// Kartu sambutan, kotak Titik awal / Tanggal / Durasi (ketuk → lembar bawah), chip moda,
// timeline tempat terpilih + tombol tambah dari Katalog Tempat.
// Titik awal dicari lewat PlaceSearchInput (saran lokal + OpenStreetMap Nominatim).
// Durasi berisi jumlah hari & batas jam per hari (min. 3 jam); FillMeter memastikan tempat cukup mengisi batas itu.
export default function BuatItineraryScreen({ navigation, route }) {
  const prefill = route.params?.prefill;
  const plan = usePlan();
  const toast = useToast();
  const dialog = useDialog();
  const { isLoggedIn, user } = useAuth();
  const today = toISODate();
  const [sheet, setSheet] = useState(null); // 'start' | 'date' | 'duration' | null

  // Agen wisata (opsional): dipilih di layar Pilih Agen Wisata, kembali lewat route.params.agentId
  const [agentId, setAgentId] = useState(null);
  useEffect(() => {
    if (route.params?.agentId !== undefined) setAgentId(route.params.agentId);
  }, [route.params?.agentId]);

  // Dari template: isi ulang pilihan tempat
  useEffect(() => {
    if (prefill?.place_ids?.length) plan.replace(prefill.place_ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  const { data: catalog } = useApi(() => getPlaces(), []);
  const byId = useMemo(() => Object.fromEntries((catalog?.items || []).map((p) => [p.id, p])), [catalog]);
  const selected = plan.selectedIds.map((id) => byId[id] || plan.placesById[id] || { id, name: id });

  // Saran titik awal: titik populer + tempat di Katalog Tempat (tanpa internet tambahan)
  const startOptions = useMemo(
    () => [
      ...START_POINTS.map((s) => ({ ...s, subtitle: 'Titik populer', source: 'local' })),
      ...(catalog?.items || []).map((p) => ({ key: `place-${p.id}`, label: p.name, subtitle: p.region_name || 'Katalog Tempat', lat: p.lat, lon: p.lon, source: 'catalog' })),
    ],
    [catalog],
  );

  const initialDays = prefill?.days || 1;
  const { values, errors, setValue, handleSubmit, setErrors } = useForm(
    { title: prefill?.title || '', startPoint: START_POINTS[0], startDate: addDays(today, 1), days: initialDays, mode: 'motor', maxHours: RULES.defaultMaxHours },
    (v) => {
      const fillNow = fillStatus({ totalMin: estimatePlan(selected, v.startPoint, TRAVEL_MODES.find((m) => m.key === v.mode)?.api).totalMin, days: v.days, maxHours: v.maxHours });
      return validateItinerary({ placeIds: plan.selectedIds, startPoint: v.startPoint, startDate: v.startDate, days: v.days, today, maxHours: v.maxHours, fill: fillNow });
    },
  );

  // Perkiraan isi jadwal, diperbarui setiap tempat / titik awal / hari / jam / moda berubah
  const travelMode = TRAVEL_MODES.find((m) => m.key === values.mode)?.api || 'driving';
  const estimate = useMemo(() => estimatePlan(selected, values.startPoint, travelMode), [selected, values.startPoint, travelMode]);
  const fill = fillStatus({ totalMin: estimate.totalMin, days: values.days, maxHours: values.maxHours });

  // Galat batas jam hilang begitu tempat sudah cukup
  useEffect(() => {
    if (errors.maxHours && fill.status !== 'kurang') setErrors((e) => ({ ...e, maxHours: undefined }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fill.status]);

  const submit = (v) => {
    if (!isLoggedIn) {
      dialog.alert('Masuk dulu', 'Itinerary disimpan di akunmu agar bisa diubah dan dibagikan.', [
        { text: 'Nanti', style: 'cancel' },
        { text: 'Masuk', onPress: () => navigation.navigate(ROUTES.AUTH) },
      ], { tone: 'primary', label: 'Akun', icon: 'person-circle-outline' });
      return;
    }
    const sp = v.startPoint;
    const mode = TRAVEL_MODES.find((m) => m.key === v.mode);
    const payload = {
      ...(v.title.trim() ? { title: v.title.trim() } : {}),
      place_ids: plan.selectedIds,
      start_point: { lat: sp.lat, lon: sp.lon },
      start_date: v.startDate,
      days: v.days,
      travel_mode: mode.api,
      max_hours: v.maxHours,
      ...(agent ? { agent_id: agent.id } : {}),
    };
    // Tempat makan Xplore ditambahkan setelah itinerary dibuat (lihat MenyusunScreen)
    navigation.navigate(ROUTES.MENYUSUN, { payload, placeCount: plan.selectedIds.length, foods: plan.foods });
  };

  const goCatalog = () => navigation.navigate(ROUTES.MAIN, { screen: ROUTES.JELAJAHI });

  // Kartu "Tawaran agen" hanya tampil bila rute punya agen (Figma Card/Tawaran-Agen). Data dari GET /agents.
  const routeKey = plan.selectedIds.join(',');
  const offers = useApi(() => getAgents(), []);
  const agentOffers = routeKey ? offers.data || [] : [];
  // Agen terpilih: dari daftar tawaran, atau ambil sendiri bila tidak ada di daftar
  const pickedAgent = useApi(() => (agentId && !agentOffers.some((a) => a.id === agentId) ? getAgent(agentId).catch(() => null) : Promise.resolve(null)), [agentId, offers.data]);
  const agent = agentId ? agentOffers.find((a) => a.id === agentId) || pickedAgent.data : null;
  const openAgents = () =>
    navigation.navigate(ROUTES.PILIH_AGEN, {
      placeIds: plan.selectedIds,
      routeTitle: titleFromNames(selected.map((p) => p.name), 'Rencana baru'),
      days: values.days,
      startDate: values.startDate,
      agentId,
    });
  const clearAgent = () => {
    setAgentId(null);
    navigation.setParams({ agentId: null });
  };
  const firstName = String(user?.name || '').trim().split(/\s+/)[0];

  return (
    <View style={styles.root}>
      <Screen
        keyboard
        gap={14}
        header={<HeaderBar title="Buat Itinerary" onBack={() => navigation.goBack()} />}
        footer={<Button title="Susun rencana" onPress={handleSubmit(submit)} testID="btn-susun" />}
      >
        <HeroCard
          place={selected[0] || { category: 'tebing' }}
          eyebrow={prefill?.title ? `Dari template · ${prefill.title}` : 'Rencana baru'}
          title={firstName ? `Mau ke mana, ${firstName}?` : 'Mau ke mana?'}
          subtitle="Pilih tempat, kami susun urutan dan jamnya"
          height={104}
        />

        <FieldTile icon="location-outline" label="Titik awal" value={values.startPoint?.label} placeholder="Cari titik awal" onPress={() => setSheet('start')} error={errors.startPoint} testID="field-start" />

        <View style={styles.row}>
          <FieldTile style={styles.flex} icon="calendar-outline" label="Tanggal" value={formatDateWithYear(values.startDate).replace(/^\w+, /, '')} onPress={() => setSheet('date')} error={errors.startDate} testID="field-date" />
          <FieldTile
            style={styles.flex}
            icon="time-outline"
            label="Durasi"
            value={`${values.days} hari · ${values.maxHours} jam`}
            onPress={() => setSheet('duration')}
            error={errors.days}
            active={Boolean(errors.maxHours)}
            testID="field-duration"
          />
        </View>

        <CategoryChips wrap items={TRAVEL_MODES.map((m) => ({ key: m.key, label: m.label }))} selected={values.mode} onSelect={(m) => setValue('mode', m)} />

        <SectionHeader title="Tempat terpilih" meta={`${selected.length} tempat`} />
        {selected.length ? (
          <View>
            {selected.map((p, i) => (
              <SelectedPlaceRow key={p.id} place={p} index={i} isLast={i === selected.length - 1} onRemove={() => {
                  plan.remove(p.id);
                  toast.show(planToast(p, false, selected.length - 1));
                }} />
            ))}
          </View>
        ) : (
          <AppText variant="bodySm" color="textSecondary">
            Belum ada tempat. Ketuk hati di kartu Jelajahi atau tombol di bawah.
          </AppText>
        )}
        {plan.foods.length ? (
          <>
            <SectionHeader title="Tempat makan" meta={`${plan.foods.length} dari Bandung Xplore`} />
            <View testID="selected-foods">
              {plan.foods.map((f, i) => (
                <SelectedPlaceRow
                  key={`food-${f.id}`}
                  place={f}
                  index={i}
                  isLast={i === plan.foods.length - 1}
                  imageSource={getFoodImage(f)}
                  meta={[f.cuisine || 'Kuliner', f.halal ? 'Halal' : null].filter(Boolean).join(' · ')}
                  testIDPrefix="remove-food"
                  onRemove={() => {
                    plan.removeFood(f.id);
                    toast.show(planToast(f, false, plan.count - 1));
                  }}
                />
              ))}
            </View>
          </>
        ) : null}
        <DashedButton title="Tambah dari Katalog Tempat" onPress={goCatalog} testID="btn-add-catalog" />
        {errors.places ? (
          <AppText variant="caption" color="danger">
            {errors.places}
          </AppText>
        ) : null}

        {selected.length ? <FillMeter perDayMin={fill.perDayMin} maxHours={values.maxHours} status={fill.status} /> : null}
        {errors.maxHours ? (
          <AppText variant="caption" color="danger">
            {errors.maxHours}
          </AppText>
        ) : null}

        {/* Bantuan perjalanan: paling bawah, tepat sebelum "Susun rencana" */}
        {agentOffers.length ? (
          <>
            <SectionHeader title="Bantuan perjalanan" meta="Opsional" />
            {agent ? (
              <AgentOfferCard
                tag="Agen terpilih"
                title={agent.name}
                text={`${agent.vehicle} · ${formatRupiah(agent.priceGroup)}/grup`}
                ctaLabel="Ganti agen"
                onPress={openAgents}
                onClear={clearAgent}
                testID="agent-offer"
              />
            ) : (
              <AgentOfferCard
                title="Butuh pemandu & transportasi?"
                text={`${agentOffers.length} agen mitra · mulai ${formatRupiah(Math.min(...agentOffers.map(pricePerPerson)))}/orang`}
                onPress={openAgents}
                testID="agent-offer"
              />
            )}
          </>
        ) : null}
      </Screen>

      <CalendarModal
        visible={sheet === 'date'}
        value={values.startDate}
        days={values.days}
        today={today}
        onApply={(d) => {
          setValue('startDate', d);
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />

      <Modal visible={sheet === 'start' || sheet === 'duration'} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setSheet(null)}>
        <BottomSheet onClose={() => setSheet(null)}>
          {sheet === 'start' ? (
            <>
              <AppText variant="h3">Titik awal</AppText>
              <PlaceSearchInput
                label="Cari lokasi"
                value={values.startPoint}
                onChange={(p) => {
                  setValue('startPoint', p);
                  if (p) setSheet(null);
                }}
                localOptions={startOptions}
                error={errors.startPoint}
              />
            </>
          ) : sheet === 'duration' ? (
            <>
              <AppText variant="h3">Durasi</AppText>
              <Stepper label="Jumlah hari" value={values.days} min={1} max={RULES.maxDays} onChange={(n) => setValue('days', n)} format={(n) => `${n} hari`} error={errors.days} />
              <Stepper label={`Batas jam per hari (min. ${RULES.minMaxHours} jam)`} value={values.maxHours} min={RULES.minMaxHours} max={RULES.maxMaxHours} onChange={(n) => setValue('maxHours', n)} format={(n) => `${n} jam`} />
              {selected.length ? <FillMeter perDayMin={fill.perDayMin} maxHours={values.maxHours} status={fill.status} /> : null}
              <Button title="Selesai" onPress={() => setSheet(null)} />
            </>
          ) : null}
        </BottomSheet>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  flex: { flex: 1 },
});
