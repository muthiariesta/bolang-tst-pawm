import { useMemo, useState } from 'react';
import { View, Linking, StyleSheet } from 'react-native';
import AgentCard from '../components/AgentCard';
import AppText from '../components/AppText';
import Chip from '../components/Chip';
import HeaderBar from '../components/HeaderBar';
import Icon from '../components/Icon';
import Screen from '../components/Screen';
import StateView from '../components/StateView';
import useApi from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { contactAgent, getAgents } from '../services/ApiService';
import { AGENT_SERVICES } from '../data/agents';
import { dayNameShort, formatDateShort } from '../utils/format';
import { ROUTES } from '../navigation/routes';
import { COLORS } from '../theme/colors';
import { RADIUS } from '../theme/spacing';
import { MAX_WIDTH } from '../theme/layout';

// Figma 57 · Pilih Agen Wisata.
// params: { routeTitle, days, startDate, agentId? }
// Daftar dari GET /agents (urut dari harga termurah, sesuai server).
// Hubungi → POST /agents/{id}/contact lalu buka link WhatsApp. Pilih → kembali ke Buat Itinerary dengan agen terpilih.
export default function PilihAgenScreen({ navigation, route }) {
  const { routeTitle, days = 1, startDate, agentId } = route.params || {};
  const dialog = useDialog();
  const { token } = useAuth();
  const [contacting, setContacting] = useState(null);
  const [services, setServices] = useState(AGENT_SERVICES.map((s) => s.key)); // default: pemandu & transportasi

  const { data, loading, error, reload } = useApi(() => getAgents(), []);
  // Layanan yang dipilih wajib ada semua; urutan dari API tetap dipakai
  const agents = useMemo(() => (data || []).filter((a) => services.every((s) => a.services.includes(s))), [data, services]);
  const toggleService = (key) => setServices((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  const contact = async (agent) => {
    if (contacting) return;
    setContacting(agent.id);
    try {
      const res = await contactAgent(token, agent.id);
      await Linking.openURL(res.whatsapp_url);
    } catch (e) {
      dialog.alert('Tidak bisa menghubungi', e.message || `Coba hubungi ${agent.name} lagi nanti.`, undefined, {
        tone: 'primary',
        label: 'Agen wisata',
        icon: 'chatbubble-outline',
      });
    } finally {
      setContacting(null);
    }
  };

  const choose = (agent) => navigation.popTo(ROUTES.BUAT_ITINERARY, { agentId: agent.id }, { merge: true });

  return (
    <Screen
      maxWidth={MAX_WIDTH.form}
      gap={14}
      header={<HeaderBar title="Pilih agen wisata" subtitle={[routeTitle, `${days} hari`].filter(Boolean).join(' · ')} onBack={() => navigation.goBack()} />}
    >
      <View style={styles.chips}>
        {AGENT_SERVICES.map((s) => (
          <Chip key={s.key} label={s.label} icon={services.includes(s.key) ? 'checkmark' : undefined} selected={services.includes(s.key)} onPress={() => toggleService(s.key)} testID={`service-${s.key}`} />
        ))}
        {startDate ? <Chip label={`${dayNameShort(startDate)}, ${formatDateShort(startDate)}`} icon="calendar-outline" /> : null}
      </View>

      <View style={styles.note}>
        <Icon name="shield-checkmark-outline" size={18} color="primaryDark" />
        <AppText variant="caption" color="primaryDark" style={styles.flex}>
          Semua agen di sini mitra terverifikasi Bolang. Harga per grup, belum termasuk tiket masuk.
        </AppText>
      </View>

      {loading ? (
        <StateView compact loading />
      ) : error ? (
        <StateView compact error={error} onRetry={reload} />
      ) : agents.length ? (
        <>
          <AppText variant="label" color="muted">{`${agents.length} agen menawarkan rute ini`}</AppText>
          {agents.map((a) => (
            <AgentCard key={a.id} agent={a} selected={a.id === agentId} onContact={contact} onSelect={choose} />
          ))}
        </>
      ) : (
        <StateView compact empty emptyIcon="briefcase-outline" emptyTitle="Belum ada agen" emptyText="Belum ada agen yang menawarkan layanan ini untuk rutemu." />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.primarySoft, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 12 },
  flex: { flex: 1 },
});
