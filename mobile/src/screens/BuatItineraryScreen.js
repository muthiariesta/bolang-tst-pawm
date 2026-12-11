import { useEffect, useMemo, useState } from 'react';
import { View, Modal, Pressable, StyleSheet } from 'react-native';
import * as Location from 'expo-location';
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
import Icon from '../components/Icon';
import IconBox from '../components/IconBox';
import PlaceSearchInput from '../components/PlaceSearchInput';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import SelectedPlaceRow from '../components/SelectedPlaceRow';
import Stepper from '../components/Stepper';
import useApi from '../hooks/useApi';
import useForm from '../hooks/useForm';
import { useAuth } from '../context/AuthContext';
import { useLocation } from '../context/LocationContext';
import { usePlan } from '../context/PlanContext';
import { useToast, planToast } from '../context/ToastContext';
import { useDialog } from '../context/DialogContext';
import { getAgents, getFoodDetail, getPlaces } from '../services/ApiService';
import { getFoodImage } from '../data/placeImages';
import { RULES, START_POINTS, TRAVEL_MODES } from '../data/constants';
import { addDays, formatDateWithYear, formatRupiah, toISODate } from '../utils/format';
import { validateItinerary } from '../utils/validators';
import { estimatePlan, fillStatus } from '../utils/itinerary';
import { dayHoursFromEstimate } from '../utils/agentOrder';
import { ROUTES } from '../navigation/routes';
import { COLORS } from '../theme/colors';

export default function BuatItineraryScreen({ navigation, route }) {
  const prefill = route.params?.prefill;
  const plan = usePlan();
  const toast = useToast();
  const dialog = useDialog();
  const { isLoggedIn, user } = useAuth();
  const today = toISODate();
  const [sheet, setSheet] = useState(null); // 'start' | 'date' | 'duration' | null

  useEffect(() => {
    if (prefill?.place_ids?.length) plan.replace(prefill.place_ids, [], prefill.foods);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  const { data: catalog } = useApi(() => getPlaces(), []);
  const byId = useMemo(() => Object.fromEntries((catalog?.items || []).map((p) => [p.id, p])), [catalog]);
  const selected = plan.selectedIds.map((id) => byId[id] || plan.placesById[id] || { id, name: id });

  const location = useLocation();
  const [locating, setLocating] = useState(false);
  const pickMyPosition = async () => {
    setLocating(true);
    try {
      const status = await location.ask('titik');
      if (status !== 'granted') return;
      let c = location.coords;
      if (!c) {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy?.Balanced ?? 3 });
        c = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      }
      setValue('startPoint', { key: 'my-location', label: 'Posisi saya', subtitle: 'Lokasi GPS', lat: c.lat, lon: c.lon, source: 'gps' });
      setSheet(null);
    } catch (e) {
      toast.show({ tone: 'error', message: 'Posisimu belum terbaca', detail: 'Pastikan GPS menyala, lalu coba lagi' });
    } finally {
      setLocating(false);
    }
  };

  const startOptions = useMemo(
    () => [
      ...START_POINTS.map((s) => ({ ...s, subtitle: 'Titik populer', source: 'local' })),
      ...(catalog?.items || []).map((p) => ({ key: `place-${p.id}`, label: p.name, subtitle: p.region_name || 'Katalog Tempat', lat: p.lat, lon: p.lon, source: 'catalog' })),
    ],
    [catalog],
  );

  const foodKey = plan.foods.map((f) => f.xplore_id ?? f.id).join(',');
  const foodDetails = useApi(() => Promise.all(plan.foods.map((f) => getFoodDetail(f.xplore_id ?? f.id).catch(() => null))), [foodKey]);
  const foodStops = useMemo(
    () =>
      plan.foods.map((f, i) => {
        const d = foodDetails.data?.[i] || null;
        const visit = Number(d?.avg_visit_minutes ?? f.avg_visit_minutes ?? f.visit_min_hint) || 60;
        return { id: `food-${f.id}`, lat: d?.lat ?? f.lat ?? null, lon: d?.lon ?? f.lon ?? null, default_visit_min: Math.min(Math.max(visit, 20), 240) };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [foodKey, foodDetails.data],
  );
  const visitOfFood = (f) => foodStops.find((x) => x.id === `food-${f.id}`)?.default_visit_min;
  const stopsForEstimate = useMemo(() => [...selected, ...foodStops], [selected, foodStops]);

  const initialDays = prefill?.days || 1;
  const { values, errors, setValue, handleSubmit, setErrors } = useForm(
    { title: prefill?.title || '', startPoint: START_POINTS[0], startDate: addDays(today, 1), days: initialDays, mode: 'motor', maxHours: RULES.defaultMaxHours },
    (v) => {
      const fillNow = fillStatus({ totalMin: estimatePlan(stopsForEstimate, v.startPoint, TRAVEL_MODES.find((m) => m.key === v.mode)?.api).totalMin, days: v.days, maxHours: v.maxHours });
      return validateItinerary({ placeIds: plan.selectedIds, startPoint: v.startPoint, startDate: v.startDate, days: v.days, today, maxHours: v.maxHours, fill: fillNow });
    },
  );

  // Perkiraan isi jadwal, diperbarui setiap tempat / titik awal / hari / jam / moda berubah
  const travelMode = TRAVEL_MODES.find((m) => m.key === values.mode)?.api || 'driving';
  const estimate = useMemo(() => estimatePlan(stopsForEstimate, values.startPoint, travelMode), [stopsForEstimate, values.startPoint, travelMode]);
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
    };
    navigation.navigate(ROUTES.MENYUSUN, { payload, placeCount: plan.selectedIds.length, foods: plan.foods });
  };

  const goCatalog = () => navigation.navigate(ROUTES.MAIN, { screen: ROUTES.JELAJAHI });

  const offers = useApi(() => getAgents(), []);
  const agentOffers = plan.selectedIds.length ? offers.data || [] : [];
  const cheapestRate = agentOffers.length ? Math.min(...agentOffers.map((a) => a.ratePerHour).filter((r) => r > 0)) : 0;
  const openAgents = () =>
    navigation.navigate(ROUTES.PILIH_AGEN, {
      startDate: values.startDate,
      days: values.days,
      dayHours: dayHoursFromEstimate({ totalMin: estimate.totalMin, days: values.days, maxHours: values.maxHours, startDate: values.startDate }),
    });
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
                  dotColor={COLORS.warning}
                  meta={[f.cuisine || 'Kuliner', visitOfFood(f) ? `± ${visitOfFood(f)} mnt` : null, f.halal ? 'Halal' : null].filter(Boolean).join(' · ')}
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
            <AgentOfferCard
              title="Butuh pemandu & transportasi?"
              text={`${agentOffers.length} agen mitra, tarif mulai ${formatRupiah(cheapestRate)}/jam`}
              onPress={openAgents}
              testID="agent-offer"
            />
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
              <Pressable
                onPress={pickMyPosition}
                disabled={locating}
                style={({ pressed }) => [styles.myPos, values.startPoint?.key === 'my-location' ? styles.myPosActive : null, pressed || locating ? styles.pressed : null]}
                accessibilityRole="button"
                accessibilityLabel="Pakai posisi saya sebagai titik awal"
                testID="start-my-location"
              >
                <IconBox name="locate" tone="blue" size={40} iconSize={20} radius={12} />
                <View style={styles.flex}>
                  <AppText variant="title">{locating ? 'Mencari posisimu…' : 'Posisi saya'}</AppText>
                  <AppText variant="caption" color="muted">
                    {location.isLive ? 'Mulai dari lokasimu sekarang' : 'Pakai GPS HP sebagai titik awal'}
                  </AppText>
                </View>
                {values.startPoint?.key === 'my-location' ? <Icon name="checkmark-circle" size={22} color="primary" /> : <Icon name="chevron-forward" size={18} color="muted" />}
              </Pressable>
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
  myPos: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  myPosActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  pressed: { opacity: 0.7 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  flex: { flex: 1 },
});