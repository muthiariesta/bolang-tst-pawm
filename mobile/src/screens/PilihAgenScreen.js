import { useMemo, useState } from 'react';
import { View, Linking, StyleSheet } from 'react-native';
import AgentCard from '../components/AgentCard';
import AppText from '../components/AppText';
import Chip from '../components/Chip';
import HeaderBar from '../components/HeaderBar';
import InfoNote from '../components/InfoNote';
import Screen from '../components/Screen';
import StateView from '../components/StateView';
import useApi from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { contactAgent, getAgents, getItinerary } from '../services/ApiService';
import { AGENT_SERVICES } from '../data/agents';
import { dayHoursFromEstimate, dayHoursFromItinerary, orderEstimate } from '../utils/agentOrder';
import { dayNameShort, formatDateShort } from '../utils/format';
import { ROUTES } from '../navigation/routes';
import { MAX_WIDTH } from '../theme/layout';

export default function PilihAgenScreen({ navigation, route }) {
  const { itineraryId, startDate: paramDate, days = 1, dayHours: paramHours } = route.params || {};
  const dialog = useDialog();
  const { token, isLoggedIn, withAuth, user } = useAuth();
  const [contacting, setContacting] = useState(null);
  const [services, setServices] = useState(AGENT_SERVICES.map((s) => s.key)); // bawaan: pemandu & transportasi

  const { data, loading, error, reload } = useApi(() => getAgents(), []);
  const plan = useApi(() => (itineraryId && isLoggedIn ? withAuth(getItinerary, itineraryId) : Promise.resolve(null)), [itineraryId, isLoggedIn]);

  const startDate = plan.data?.start_date || paramDate;
  const dayHours = useMemo(() => {
    if (plan.data) return dayHoursFromItinerary(plan.data);
    return paramHours?.length ? paramHours : dayHoursFromEstimate({ totalMin: 8 * 60 * days, days, maxHours: 8, startDate });
  }, [plan.data, paramHours, days, startDate]);

  // Layanan yang dipilih wajib ada semua; agen milik akun sendiri tidak ditampilkan
  const agents = useMemo(
    () =>
      (data || [])
        .filter((a) => services.every((s) => a.services.includes(s)) && a.id !== user?.agent_id)
        .map((a) => ({ agent: a, estimate: orderEstimate(a, dayHours) })),
    [data, services, dayHours, user?.agent_id],
  );
  const cheapestId = useMemo(() => (agents.length > 1 ? [...agents].sort((a, b) => a.estimate.total - b.estimate.total)[0].agent.id : null), [agents]);
  const toggleService = (key) => setServices((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  const contact = async (agent) => {
    if (contacting) return;
    setContacting(agent.id);
    try {
      const res = await contactAgent(token, agent.id, { itinerary_id: itineraryId });
      await Linking.openURL(res.whatsapp_url);
    } catch (e) {
      dialog.alert('Tidak bisa menghubungi', e.message || `Coba hubungi ${agent.name} lagi nanti.`, undefined, { tone: 'primary', label: 'Agen wisata', icon: 'chatbubble-outline' });
    } finally {
      setContacting(null);
    }
  };

  const order = (agent) => {
    if (!isLoggedIn) {
      dialog.alert('Masuk dulu', 'Pesanan agen tersimpan di akunmu bersama rencana perjalanan.', [
        { text: 'Nanti', style: 'cancel' },
        { text: 'Masuk', onPress: () => navigation.navigate(ROUTES.AUTH) },
      ], { tone: 'primary', label: 'Akun', icon: 'person-circle-outline' });
      return;
    }
    navigation.navigate(ROUTES.PESAN_AGEN, { agentId: agent.id, agent, itineraryId, dayHours: plan.data ? null : dayHours });
  };

  const busy = loading || (itineraryId && plan.loading && !plan.data);

  return (
    <Screen maxWidth={MAX_WIDTH.form} gap={14} header={<HeaderBar title="Pilih agen wisata" onBack={() => navigation.goBack()} />}>
      <View style={styles.chips}>
        {AGENT_SERVICES.map((s) => (
          <Chip key={s.key} label={s.label} selected={services.includes(s.key)} onPress={() => toggleService(s.key)} testID={`service-${s.key}`} />
        ))}
        {startDate ? <Chip label={`${dayNameShort(startDate)}, ${formatDateShort(startDate)}`} icon="calendar-outline" /> : null}
      </View>

      <InfoNote tone="green" icon="shield-checkmark-outline">
        Semua agen merupakan mitra Bolang. Biaya dihitung berdasarkan durasi rencana dan tarif per jam, belum termasuk tiket masuk.
      </InfoNote>

      {busy ? (
        <StateView compact loading />
      ) : error ? (
        <StateView compact error={error} onRetry={reload} />
      ) : agents.length ? (
        <>
          <AppText variant="label" color="muted">{`${agents.length} agen mitra bisa kamu pesan`}</AppText>
          {agents.map(({ agent, estimate }) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              estimate={estimate}
              highlighted={agent.id === cheapestId}
              badge={agent.id === cheapestId ? { label: 'Termurah', tone: 'amber' } : null}
              actions={[
                { title: 'Hubungi', icon: 'chatbubble-outline', tone: 'ghost', onPress: () => contact(agent), loading: contacting === agent.id, testID: `agent-${agent.id}-contact` },
                { title: 'Pesan', icon: 'checkmark', onPress: () => order(agent), testID: `agent-${agent.id}-order` },
              ]}
            />
          ))}
        </>
      ) : (
        <StateView compact empty emptyIcon="briefcase-outline" emptyTitle="Belum ada agen" emptyText="Belum ada agen mitra dengan layanan ini. Coba ubah pilihan layanan." />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
