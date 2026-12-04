import { useState } from 'react';
import { View, Alert, Share, Pressable, StyleSheet } from 'react-native';
import AppText from '../components/AppText';
import Button from '../components/Button';
import Card from '../components/Card';
import DayTabs from '../components/DayTabs';
import EventAnnouncement from '../components/EventAnnouncement';
import ForecastRow from '../components/ForecastRow';
import HeaderBar from '../components/HeaderBar';
import HeroCard from '../components/HeroCard';
import Icon from '../components/Icon';
import IconButton from '../components/IconButton';
import InfoNote from '../components/InfoNote';
import ListRowCard from '../components/ListRowCard';
import PlaceImage from '../components/PlaceImage';
import RainAlert from '../components/RainAlert';
import RouteMap from '../components/RouteMap';
import Screen from '../components/Screen';
import StateView from '../components/StateView';
import StopItem from '../components/StopItem';
import UnderlineTabs from '../components/UnderlineTabs';
import WeatherChip from '../components/WeatherChip';
import useApi from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { getItinerary, updateItinerary, shareItinerary, deleteItinerary, getEvents } from '../services/ApiService';
import { addDays, dayNameShort, formatDateLong, formatDateRange, formatDateShort, relativeDayLabel } from '../utils/format';
import {
  allStops,
  buildReorderPayload,
  itineraryTitle,
  legAfterStop,
  moveItem,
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
import { SHADOW } from '../theme/spacing';
import { MAX_WIDTH } from '../theme/layout';
import { ROUTES } from '../navigation/routes';

// Figma 19 · Detail Itinerary — Timeline
// Kartu ringkasan foto + tab Itinerary | Tempat | Cuaca | Peta.
//   Itinerary : semua hari dalam satu timeline (cuaca per hari, RAIN_RISK, pengumuman acara di tanggal itu), lalu tidak terjadwal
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
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null); // salinan stop semua hari saat mode ubah urutan
  const [busy, setBusy] = useState(null); // 'save' | 'finish' | 'share' | 'refresh' | 'delete'

  // Acara budaya selama rentang itinerary (sekali ambil, lalu disaring per hari)
  const startDate = it?.start_date;
  const totalDays = it?.days || 1;
  const events = useApi(() => (startDate ? getEvents(null, startDate, addDays(startDate, totalDays - 1)) : Promise.resolve([])), [startDate, totalDays]);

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
  const updated = it.updated_at || it.created_at;
  const subtitle = [STATUS_LABELS[status], updated ? `diperbarui ${relativeDayLabel(String(updated).slice(0, 10)).toLowerCase()}` : null].filter(Boolean).join(' · ');

  const eventsOn = (dayPlan) => {
    const regions = [...new Set((dayPlan.stops || []).map((s) => String(s.place_snapshot?.region_code || '').slice(0, 5)).filter(Boolean))];
    const ids = (dayPlan.stops || []).map(stopPlaceId);
    return (events.data || []).filter((e) => e.date === dayPlan.date && (ids.includes(e.place_id) || regions.some((r) => String(e.region_code || '').startsWith(r))));
  };
  const showEvent = (e) => Alert.alert(e.title, [e.summary, e.time ? `Mulai pukul ${e.time}` : null].filter(Boolean).join('\n\n'));

  // ---- aksi ---------------------------------------------------------------
  const run = async (key, fn, successMsg) => {
    setBusy(key);
    try {
      const result = await fn();
      if (successMsg) Alert.alert('Berhasil', successMsg);
      return result;
    } catch (e) {
      Alert.alert('Gagal', e.message);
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

  const move = (dayIndex, index, dir) => setDraft((prev) => prev.map((list, di) => (di === dayIndex ? moveItem(list, index, index + dir) : list)));
  const toggleLock = (dayIndex, index) =>
    setDraft((prev) => prev.map((list, di) => (di === dayIndex ? list.map((s, si) => (si === index ? { ...s, locked: !s.locked } : s)) : list)));

  const saveOrder = async () => {
    const result = await run('save', () => withAuth(updateItinerary, id, buildReorderPayload(draft)));
    if (result) {
      setData(result);
      setEditing(false);
    }
  };

  const markDone = () =>
    Alert.alert('Tandai selesai?', 'Itinerary berstatus selesai bisa dibagikan sebagai template.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Tandai selesai',
        onPress: async () => {
          const result = await run('finish', () => withAuth(updateItinerary, id, { status: 'selesai' }));
          if (result) setData(result);
        },
      },
    ]);

  const shareAsTemplate = async () => {
    const tpl = await run('share', () => withAuth(shareItinerary, id));
    if (tpl) {
      Alert.alert('Dibagikan', 'Itinerary kini tampil di tab Template tanpa data pribadimu.', [
        { text: 'OK' },
        { text: 'Lihat Template', onPress: () => navigation.navigate(ROUTES.MAIN, { screen: ROUTES.TEMPLATE }) },
      ]);
    }
  };

  // Hapus permanen, lalu kembali ke daftar (Rencana saya memuat ulang saat fokus)
  const confirmDelete = () =>
    Alert.alert('Hapus itinerary?', `"${title}" akan dihapus permanen. Template yang sudah dibagikan tidak ikut terhapus.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          setBusy('delete');
          try {
            await withAuth(deleteItinerary, id);
            navigation.goBack();
          } catch (e) {
            setBusy(null);
            Alert.alert('Gagal menghapus', e.message);
          }
        },
      },
    ]);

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
      {editing ? (
        <InfoNote tone="purple" icon="swap-vertical-outline">
          Ubah urutan dengan tombol panah. Stop yang dikunci tidak dipindahkan saat jadwal dihitung ulang.
        </InfoNote>
      ) : null}

      {dayPlans.map((dayPlan, di) => {
        const stops = editing ? draft[di] : dayPlan.stops || [];
        const warning = rainWarning(dayPlan);
        return (
          <View key={dayPlan.date || di} style={styles.day}>
            {dayHeader(dayPlan, di)}
            {!editing ? <EventAnnouncement title={`Ada acara budaya di ${formatDateShort(dayPlan.date)}`} events={eventsOn(dayPlan)} onPressEvent={showEvent} /> : null}
            {warning && !editing ? (
              <RainAlert
                probability={dayPlan.weather?.precipitation_probability ?? 70}
                alternativesCount={warning.alternatives?.length || 0}
                onPress={() => navigation.navigate(ROUTES.USULAN_PENGGANTI, { itinerary: it, warning })}
              />
            ) : null}
            {stops.length ? (
              <View>
                {stops.map((s, i) => (
                  <StopItem
                    key={stopPlaceId(s)}
                    stop={s}
                    index={i}
                    leg={editing ? null : legAfterStop(dayPlan, i)}
                    isLast={i === stops.length - 1}
                    editing={editing}
                    canMoveUp={i > 0}
                    canMoveDown={i < stops.length - 1}
                    onMoveUp={() => move(di, i, -1)}
                    onMoveDown={() => move(di, i, 1)}
                    onToggleLock={() => toggleLock(di, i)}
                    onPress={() => openPlace(s)}
                  />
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
              status={s.locked ? { label: 'Dikunci', tone: 'purple' } : null}
              onPress={() => openPlace(s)}
            />
          ))}
        </View>
      ))}
    </>
  );

  const cuaca = (
    <>
      <AppText variant="bodySm" color="textSecondary">
        Prakiraan per hari di lokasi itinerary. Hari dengan tempat ruang terbuka dan peluang hujan tinggi ditandai RAIN_RISK.
      </AppText>
      <View style={styles.list}>
        {dayPlans.map((d, i) => (
          <ForecastRow key={d.date || i} label={`Hari ${i + 1}`} weather={d.weather ? { date: d.date, ...d.weather } : { date: d.date }} warnOutdoor={(d.stops || []).some((s) => s.place_snapshot?.outdoor)} />
        ))}
      </View>
    </>
  );

  const mapIndex = Math.min(mapDay, Math.max(dayPlans.length - 1, 0));
  const peta = (
    <>
      {dayPlans.length > 1 ? <DayTabs count={dayPlans.length} selected={mapIndex} onSelect={setMapDay} /> : null}
      <RouteMap stops={dayPlans[mapIndex]?.stops || []} start={it.start_point} travelMode={it.travel_mode || 'driving'} height={320} />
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

      {tab === 'itinerary' && !editing ? (
        <Pressable onPress={() => setTab('peta')} style={styles.mapPill} accessibilityRole="button" accessibilityLabel="Lihat peta rute">
          <Icon name="location-outline" size={18} color="primaryDark" />
          <AppText variant="label" color="primaryDark">
            Lihat peta
          </AppText>
        </Pressable>
      ) : null}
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
  mapPill: {
    position: 'absolute',
    right: 20,
    bottom: 110,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: COLORS.card,
    ...SHADOW.float,
  },
});
