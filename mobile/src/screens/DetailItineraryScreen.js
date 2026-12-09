import { useState } from 'react';
import { View, Share, StyleSheet } from 'react-native';
import AddPlaceSheet from '../components/AddPlaceSheet';
import AppText from '../components/AppText';
import Button from '../components/Button';
import Card from '../components/Card';
import AppModal from '../components/AppModal';
import DashedButton from '../components/DashedButton';
import DayTabs from '../components/DayTabs';
import DeleteItineraryModal from '../components/DeleteItineraryModal';
import DraggableList from '../components/DraggableList';
import HeaderBar from '../components/HeaderBar';
import HeroCard from '../components/HeroCard';
import IconButton from '../components/IconButton';
import InfoNote from '../components/InfoNote';
import ListRowCard from '../components/ListRowCard';
import PlaceImage from '../components/PlaceImage';
import RainAlert from '../components/RainAlert';
import InteractiveMap from '../components/InteractiveMap';
import Screen from '../components/Screen';
import StateView from '../components/StateView';
import StopItem from '../components/StopItem';
import UnderlineTabs from '../components/UnderlineTabs';
import WeatherChip from '../components/WeatherChip';
import WeatherHero from '../components/WeatherHero';
import useApi from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDialog } from '../context/DialogContext';
import { addPlaceToItinerary, getItinerary, updateItinerary, shareItinerary, deleteItinerary } from '../services/ApiService';
import { dayNameShort, formatDateLong, formatDateRange, formatDateShort } from '../utils/format';
import {
  allStops,
  buildReorderPayload,
  itineraryPlaceIds,
  itineraryTitle,
  legAfterStop,
  placeCount,
  rainWarning,
  reasonLabel,
  statusOf,
  STATUS_LABELS,
  stopName,
  stopPlaceId,
  travelModeLabel,
} from '../utils/itinerary';
import { COLORS, STATUS_TONE } from '../theme/colors';
import { MAX_WIDTH } from '../theme/layout';
import { ROUTES } from '../navigation/routes';
import { notifyItinerariesChanged } from '../utils/appEvents';

// Figma 19 · Detail Itinerary — Timeline
// Kartu ringkasan foto + tab Itinerary | Tempat | Cuaca | Peta.
//   Itinerary : semua hari dalam satu timeline (cuaca per hari; bila RAIN_RISK, cuaca digabung ke kartu peringatan), lalu tidak terjadwal
//   Tempat    : daftar tempat per hari · Cuaca : prakiraan per hari · Peta : rute OpenStreetMap per hari
// US-03 (rute & cuaca), US-04 (ubah urutan & kunci), US-06 (bagikan), hapus itinerary.
const TABS = [
  { key: 'itinerary', label: 'Itinerary' },
  { key: 'tempat', label: 'Tempat' },
  { key: 'cuaca', label: 'Cuaca' },
  { key: 'peta', label: 'Peta' },
];

export default function DetailItineraryScreen({ navigation, route }) {
  const { id, itinerary: initial } = route.params;
  const { withAuth } = useAuth();
  const { data: it, setData, loading, error, refreshing, refetch, reload } = useApi(() => withAuth(getItinerary, id), [id], { initialData: initial || null });

  const [tab, setTab] = useState('itinerary');
  const [mapDay, setMapDay] = useState(0);
  const [weatherDay, setWeatherDay] = useState(0); // hari yang ditampilkan di tab Cuaca
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null); // salinan stop semua hari saat mode ubah urutan
  const [busy, setBusy] = useState(null); // 'save' | 'finish' | 'share' | 'refresh' | 'delete'
  const [confirmDone, setConfirmDone] = useState(false); // pop-up "Tandai selesai"
  const [confirmDel, setConfirmDel] = useState(false); // pop-up hapus itinerary
  const toast = useToast();
  const dialog = useDialog();
  const [dragging, setDragging] = useState(false); // scroll layar dimatikan selama menyeret stop
  const [adding, setAdding] = useState(false); // lembar "Tambah tempat"
  const [addingId, setAddingId] = useState(null); // tempat yang sedang dikirim ke server

  if (!it) {
    return (
      <View style={styles.root}>
        <HeaderBar title="Detail Rencana" onBack={() => navigation.goBack()} />
        <StateView loading={loading} error={error} onRetry={reload} />
      </View>
    );
  }

  const dayPlans = it.day_plans || [];
  const status = statusOf(it);
  const title = itineraryTitle(it);
  const cover = allStops(it)[0]?.place_snapshot;
  const subtitle = STATUS_LABELS[status];


  // ---- aksi ---------------------------------------------------------------
  const run = async (key, fn, successMsg) => {
    setBusy(key);
    try {
      const result = await fn();
      if (successMsg) dialog.alert('Berhasil', successMsg, undefined, { tone: 'primary', label: 'Berhasil', icon: 'checkmark-circle-outline' });
      return result;
    } catch (e) {
      dialog.alert('Gagal', e.message, undefined, { tone: 'danger', label: 'Gagal', icon: 'alert-circle-outline' });
      return null;
    } finally {
      setBusy(null);
    }
  };

  const startEdit = () => {
    setDraft(dayPlans.map((d) => (d.stops || []).map((s) => ({ ...s }))));
    setTab('itinerary');
    setEditing(true);
  };

  const reorderDay = (dayIndex, next) => setDraft((prev) => prev.map((list, di) => (di === dayIndex ? next : list)));
  const toggleLock = (dayIndex, index) =>
    setDraft((prev) => prev.map((list, di) => (di === dayIndex ? list.map((s, si) => (si === index ? { ...s, locked: !s.locked } : s)) : list)));

  const saveOrder = async () => {
    const result = await run('save', () => withAuth(updateItinerary, id, buildReorderPayload(draft)));
    if (result) {
      setData(result);
      setEditing(false);
    }
  };

  // Pop-up konfirmasi bergaya Bolang (AppModal), bukan Alert bawaan
  const markDone = () => setConfirmDone(true);
  const confirmMarkDone = async () => {
    // tutup konfirmasi dulu: bila gagal, pop-up "Gagal" tidak bertumpuk di atasnya (iOS tidak bisa dua modal)
    setConfirmDone(false);
    const result = await run('finish', () => withAuth(updateItinerary, id, { status: 'selesai' }));
    if (result) {
      setData(result);
      toast.show({ tone: 'success', message: 'Itinerary ditandai selesai', detail: 'Sekarang bisa dibagikan sebagai template' });
    }
  };

  const shareAsTemplate = async () => {
    const tpl = await run('share', () => withAuth(shareItinerary, id));
    if (tpl) {
      dialog.alert('Dibagikan', 'Itinerary kini tampil di tab Template', [
        { text: 'Oke', style: 'cancel' },
        { text: 'Lihat Template', onPress: () => navigation.navigate(ROUTES.MAIN, { screen: ROUTES.TEMPLATE }) },
      ], { tone: 'primary', });
    }
  };

  // Hapus permanen lewat pop-up Bolang, lalu kembali ke daftar (Rencana saya memuat ulang saat fokus)
  const confirmDelete = () => setConfirmDel(true);
  const doDelete = async () => {
    setBusy('delete');
    try {
      await withAuth(deleteItinerary, id);
      setConfirmDel(false);
      toast.show({ tone: 'remove', message: 'Itinerary dihapus', detail: title });
      navigation.goBack();
    } catch (e) {
      setBusy(null);
      setConfirmDel(false);
      toast.show({ tone: 'error', message: 'Gagal menghapus itinerary', detail: e.message });
    }
  };

  // Tambah tempat dari Katalog Tempat ke akhir itinerary; server menghitung ulang jadwalnya.
  const addPlace = async (p) => {
    setAddingId(p.id);
    try {
      const result = await withAuth(addPlaceToItinerary, id, { place_id: p.id });
      setData(result);
      notifyItinerariesChanged();
      const unscheduled = (result?.unscheduled || []).some((u) => (u.place_id ?? u.place_snapshot?.id) === p.id);
      toast.show(
        unscheduled
          ? { tone: 'info', message: `${p.name} ditambahkan`, detail: 'Belum muat di jadwal, lihat bagian Tidak terjadwal' }
          : { tone: 'success', message: `${p.name} ditambahkan ke rencana`, detail: `${placeCount(result)} tempat` },
      );
    } catch (e) {
      toast.show({ tone: 'error', message: 'Gagal menambah tempat', detail: e.message });
    } finally {
      setAddingId(null);
      setAdding(false); // ditutup juga saat gagal supaya notifikasinya terlihat
    }
  };
  const addButton = <DashedButton title="Tambah tempat" onPress={() => setAdding(true)} testID="btn-add-place" />;

  // needs_refresh: hitung ulang dengan urutan yang sama
  const refreshData = async () => {
    const result = await run('refresh', () => withAuth(updateItinerary, id, buildReorderPayload(dayPlans.map((d) => d.stops || []))));
    if (result) setData(result);
  };

  const shareText = () => {
    const lines = [`${title} · ${formatDateRange(it.start_date, it.days)}`];
    dayPlans.forEach((d, i) => {
      lines.push(`\nHari ${i + 1} (${formatDateLong(d.date)})`);
      (d.stops || []).forEach((s, si) => lines.push(`${si + 1}. ${s.start_time || s.arrival_time} ${stopName(s)}`));
    });
    Share.share({ message: lines.join('\n') });
  };

  const openPlace = (s) => navigation.navigate(ROUTES.DETAIL_TEMPAT, { placeId: stopPlaceId(s) });

  // ---- isi tab ---------------------------------------------------------------
  const dayHeader = (dayPlan, i, withWeather = true) => (
    <View style={styles.dayHeader}>
      <View style={styles.dayTitle}>
        <AppText variant="h3">{`Hari ${i + 1}`}</AppText>
        <AppText variant="bodySm" color="muted">{` · ${dayNameShort(dayPlan.date)}, ${formatDateShort(dayPlan.date)}`}</AppText>
      </View>
      {withWeather ? <WeatherChip weather={dayPlan.weather} /> : null}
    </View>
  );

  const timeline = (
    <>
      {dayPlans.map((dayPlan, di) => {
        const stops = editing ? draft[di] : dayPlan.stops || [];
        const warning = rainWarning(dayPlan);
        return (
          <View key={dayPlan.date || di} style={styles.day}>
            {/* bila ada RAIN_RISK, info cuaca digabung ke kartu peringatan (chip di samping judul hari disembunyikan) */}
            {dayHeader(dayPlan, di, !(warning && !editing))}
            {warning && !editing ? (
              <RainAlert
                probability={dayPlan.weather?.precipitation_probability ?? 70}
                weather={dayPlan.weather}
                placeName={stopName((dayPlan.stops || []).find((s) => stopPlaceId(s) === warning.place_id))}
                alternativesCount={warning.alternatives?.length || 0}
                onPress={() => navigation.navigate(ROUTES.USULAN_PENGGANTI, { itinerary: it, warning })}
              />
            ) : null}
            {stops.length && editing ? (
              <DraggableList
                items={stops}
                keyOf={(s) => stopPlaceId(s)}
                isLocked={(s) => Boolean(s.locked)}
                onReorder={(next) => reorderDay(di, next)}
                onDragChange={setDragging}
                renderItem={(s, i, { dragHandlers, active }) => (
                  <StopItem stop={s} index={i} isLast={i === stops.length - 1} editing dragHandlers={dragHandlers} active={active} onToggleLock={() => toggleLock(di, i)} />
                )}
              />
            ) : stops.length ? (
              <View>
                {stops.map((s, i) => (
                  <StopItem key={stopPlaceId(s)} stop={s} index={i} leg={legAfterStop(dayPlan, i)} isLast={i === stops.length - 1} onPress={() => openPlace(s)} />
                ))}
              </View>
            ) : (
              <InfoNote tone="neutral">Belum ada stop di hari ini.</InfoNote>
            )}
          </View>
        );
      })}

      {it.unscheduled?.length && !editing ? (
        <View style={styles.day}>
          <AppText variant="h3">{`Tidak terjadwal (${it.unscheduled.length})`}</AppText>
          {it.unscheduled.map((u) => (
            <Card key={u.place_id || u.name} padding={12} style={styles.unschedCard}>
              <View style={styles.unsched}>
                <PlaceImage place={u.place_snapshot || { id: u.place_id, name: u.name, category: u.category }} radius={12} style={styles.unschedImg} />
                <View style={styles.flex}>
                  <AppText variant="title">{u.name || u.place_snapshot?.name || u.place_id}</AppText>
                  <AppText variant="bodySm" color="textSecondary">
                    {reasonLabel(u.reason)}
                  </AppText>
                </View>
              </View>
            </Card>
          ))}
        </View>
      ) : null}
      {!editing ? addButton : null}
    </>
  );

  const tempat = (
    <>
      {dayPlans.map((dayPlan, di) => (
        <View key={dayPlan.date || di} style={styles.day}>
          {dayHeader(dayPlan, di, false)}
          {(dayPlan.stops || []).map((s, i) => (
            <ListRowCard
              key={stopPlaceId(s)}
              place={s.place_snapshot}
              title={`${i + 1}. ${stopName(s)}`}
              meta={`${s.start_time || s.arrival_time || '--:--'} · ${s.visit_min} mnt`}
              metaIcon="time-outline"
              titleIcon={s.locked ? 'lock-closed' : null}
              onPress={() => openPlace(s)}
            />
          ))}
        </View>
      ))}
      {addButton}
    </>
  );

  // Tampilan cuaca sama dengan Detail Tempat (WeatherHero), satu pil per hari itinerary
  const cuacaDays = dayPlans.map((d) => ({ date: d.date, ...(d.weather || {}) }));
  const weatherIndex = Math.min(weatherDay, Math.max(dayPlans.length - 1, 0));
  const cuaca = (
    <>
      {dayPlans.length > 1 ? <DayTabs count={dayPlans.length} selected={weatherIndex} onSelect={setWeatherDay} /> : null}
      {dayPlans.some((d) => d.weather) ? (
        <WeatherHero
          days={cuacaDays}
          labels={dayPlans.map((d, i) => `Hari ${i + 1}`)}
          selected={weatherIndex}
          showStrip={false}
          placeName={stopName(dayPlans[weatherIndex]?.stops?.[0]) || title}
          outdoor={(dayPlans[weatherIndex]?.stops || []).some((s) => s.place_snapshot?.outdoor)}
        />
      ) : (
        <InfoNote tone="neutral" icon="cloud-offline-outline">
          Prakiraan cuaca belum tersedia. Cuaca muncul paling lambat 16 hari sebelum tanggal berangkat.
        </InfoNote>
      )}
    </>
  );

  const mapIndex = Math.min(mapDay, Math.max(dayPlans.length - 1, 0));
  const dayStops = dayPlans[mapIndex]?.stops || [];
  const hasStart = Number.isFinite(Number(it.start_point?.lat)) && Number.isFinite(Number(it.start_point?.lon));
  const peta = (
    <>
      {dayPlans.length > 1 ? <DayTabs count={dayPlans.length} selected={mapIndex} onSelect={setMapDay} /> : null}
      {/* Peta OpenStreetMap: pin = titik mulai, angka = urutan kunjungan (ungu = dikunci), garis = urutan rute */}
      <InteractiveMap
        title={`Rute hari ${mapIndex + 1}`}
        markers={[
          ...(dayStops.map((s, i) => ({ lat: s.place_snapshot?.lat, lon: s.place_snapshot?.lon, label: i + 1, color: s.locked ? COLORS.accent : COLORS.primary }))),
          ...(hasStart ? [{ lat: it.start_point.lat, lon: it.start_point.lon, color: COLORS.accent, pin: true }] : []),
        ]}
        line={[...(hasStart ? [it.start_point] : []), ...dayStops.map((s) => ({ lat: s.place_snapshot?.lat, lon: s.place_snapshot?.lon }))]}
        dashed
        height={320}
        accessibilityLabel={`Peta rute hari ${mapIndex + 1}, ${dayStops.length} tempat`}
      />
    </>
  );

  const footer = editing
    ? [
        <Button key="cancel" title="Batal" variant="ghost" onPress={() => setEditing(false)} />,
        <Button key="save" title="Simpan urutan" onPress={saveOrder} loading={busy === 'save'} />,
      ]
    : it.status === 'selesai'
      ? [
          <Button key="edit" title="Ubah urutan" variant="secondary" onPress={startEdit} />,
          <Button key="share" title="Bagikan template" icon="share-social-outline" onPress={shareAsTemplate} loading={busy === 'share'} />,
        ]
      : [
          <Button key="edit" title="Ubah urutan" variant="secondary" onPress={startEdit} />,
          <Button key="done" title="Tandai selesai" onPress={markDone} loading={busy === 'finish'} />,
        ];

  return (
    <View style={styles.root}>
      <Screen
        scrollEnabled={!dragging}
        maxWidth={MAX_WIDTH.content}
        refreshing={refreshing}
        onRefresh={editing ? undefined : refetch}
        header={
          <HeaderBar
            title="Detail Rencana"
            subtitle={subtitle}
            onBack={() => navigation.goBack()}
            right={
              <View style={styles.headerActions}>
                <IconButton name="share-outline" onPress={shareText} color="primaryDark" accessibilityLabel="Bagikan ringkasan" />
                <IconButton name="trash-outline" onPress={confirmDelete} color={COLORS.danger} disabled={busy === 'delete'} accessibilityLabel="Hapus itinerary" />
              </View>
            }
          />
        }
        footer={footer}
        gap={16}
      >
        <HeroCard
          place={cover}
          title={title}
          subtitle={formatDateRange(it.start_date, it.days)}
          chips={[`${it.days} hari`, `${placeCount(it)} tempat`, travelModeLabel(it)]}
          topRight={{ label: STATUS_LABELS[status], tone: STATUS_TONE[status] }}
        />

        {it.needs_refresh ? (
          <InfoNote tone="amber" icon="refresh-circle-outline" action={<Button title="Segarkan jadwal" size="sm" variant="outline" onPress={refreshData} loading={busy === 'refresh'} />}>
            Data tempat di Katalog Tempat berubah sejak itinerary dibuat. Itinerary tetap bisa dipakai, tetapi sebaiknya disegarkan.
          </InfoNote>
        ) : null}

        {!editing ? <UnderlineTabs items={TABS} value={tab} onChange={setTab} /> : null}

        {editing || tab === 'itinerary' ? timeline : tab === 'tempat' ? tempat : tab === 'cuaca' ? cuaca : peta}
      </Screen>


      <AppModal
        visible={confirmDone}
        onClose={() => setConfirmDone(false)}
        tone="primary"
        title="Perjalanan ini sudah selesai?"
        meta={[{ icon: 'map-outline', text: title, strong: true }, { icon: 'calendar-outline', text: formatDateRange(it.start_date, it.days), strong: true }]}
        primary={{ title: 'Ya, tandai selesai', icon: 'checkmark', onPress: confirmMarkDone, loading: busy === 'finish', testID: 'btn-confirm-done' }}
        secondary={{ title: 'Batal', onPress: () => setConfirmDone(false), testID: 'btn-cancel-done' }}
        testID="done-modal"
      >
        <AppText variant="body" color="textSecondary" align="center">
          Itinerary berstatus selesai bisa dibagikan sebagai template. Urutannya tetap bisa diubah setelahnya.
        </AppText>
      </AppModal>
      <AddPlaceSheet visible={adding} onClose={() => setAdding(false)} excludeIds={itineraryPlaceIds(it)} onPick={addPlace} busyId={addingId} />
      <DeleteItineraryModal
        visible={confirmDel}
        title={title}
        dateLabel={formatDateRange(it.start_date, it.days)}
        loading={busy === 'delete'}
        onConfirm={doDelete}
        onClose={() => setConfirmDel(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  headerActions: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  day: { gap: 12 },
  dayHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  dayTitle: { flexDirection: 'row', alignItems: 'baseline' },
  list: { gap: 10 },
  unschedCard: { borderStyle: 'dashed', borderColor: COLORS.warning },
  unsched: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  unschedImg: { width: 48, height: 48 },
});
