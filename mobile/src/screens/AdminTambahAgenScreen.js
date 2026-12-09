import { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import AdminOnly from '../components/AdminOnly';
import AppText from '../components/AppText';
import Button from '../components/Button';
import CategoryChips from '../components/CategoryChips';
import CustomInput from '../components/CustomInput';
import HeaderBar from '../components/HeaderBar';
import Screen from '../components/Screen';
import useForm from '../hooks/useForm';
import { useDialog } from '../context/DialogContext';
import StateView from '../components/StateView';
import { useAuth } from '../context/AuthContext';
import { createAgent, updateAgent, useAdminAgents } from '../services/agentStore';
import { formatWhatsapp, toAgentBody } from '../data/agents';
import { formatRupiah } from '../utils/format';
import { validateAgent } from '../utils/validators';
import { COLORS } from '../theme/colors';
import { SHADOW } from '../theme/spacing';

const SERVICE_CHIPS = [
  { key: 'pemandu', label: 'Pemandu', icon: 'person-outline' },
  { key: 'transportasi', label: 'Transportasi', icon: 'car-outline' },
];
const SIDE = 24; // margin kiri-kanan form

const digits = (t) => String(t ?? '').replace(/\D/g, '');

// Data agen = isi form ini saja (sama untuk Tambah & Edit)
const initialValues = (a) => ({
  name: a?.name || '',
  contact: formatWhatsapp(a?.whatsapp),
  services: a?.services || ['pemandu', 'transportasi'],
  vehicleType: a?.vehicleType || '',
  groupSize: a?.groupSize ? String(a.groupSize) : '',
  priceGuide: a?.priceGuide ? String(a.priceGuide) : '',
  priceTransport: a?.priceTransport ? String(a.priceTransport) : '',
});

// Kartu putih berjudul untuk mengelompokkan isian
function Section({ title, children }) {
  return (
    <View style={styles.section}>
      <AppText variant="h3">{title}</AppText>
      {children}
    </View>
  );
}

// Figma 65 · Admin — Tambah Agen Wisata (tombol + → "Agen wisata") dan
// Figma 70 · Admin — Edit Agen Wisata (route.params.agentId, dari Detail Agen).
// Keduanya memakai isian yang sama: nama, WhatsApp, layanan, kendaraan, kapasitas, harga.
// Simpan → POST /admin/agents (baru) atau PATCH /admin/agents/{id} (edit). Agen dari admin langsung terverifikasi.
// Hapus agen ada di Detail Agen (Figma 68/69). Hanya admin (AdminOnly + AppNavigator).
function AgentForm({ navigation, route }) {
  const agentId = route?.params?.agentId || null;
  const { agents, loading, error, refetch } = useAdminAgents({ enabled: Boolean(agentId) });
  const editing = agentId ? agents.find((a) => a.id === agentId) || null : null;

  // Edit: tunggu data agen dari API dulu supaya isian terisi
  if (agentId && !editing) {
    return (
      <Screen header={<HeaderBar title="Edit Agen" onBack={() => navigation.goBack()} />}>
        {loading ? (
          <StateView loading />
        ) : error ? (
          <StateView error={error} onRetry={refetch} />
        ) : (
          <StateView empty emptyIcon="briefcase-outline" emptyTitle="Agen tidak ditemukan" emptyText="Agen ini mungkin sudah dihapus." />
        )}
      </Screen>
    );
  }
  return <AgentFormBody navigation={navigation} editing={editing} />;
}

function AgentFormBody({ navigation, editing }) {
  const { withAuth } = useAuth();
  const dialog = useDialog();
  const [saving, setSaving] = useState(false);
  const { values, errors, handleChange, setValue, handleSubmit } = useForm(initialValues(editing), validateAgent);
  const screenTitle = editing ? 'Edit Agen' : 'Tambah Agen Wisata';
  const hasGuide = values.services.includes('pemandu');
  const hasTransport = values.services.includes('transportasi');
  const total = (hasGuide ? Number(values.priceGuide) || 0 : 0) + (hasTransport ? Number(values.priceTransport) || 0 : 0);

  const toggleService = (key) => {
    const set = values.services.includes(key) ? values.services.filter((s) => s !== key) : [...values.services, key];
    setValue('services', set);
  };

  const save = async (v) => {
    const body = toAgentBody(v);
    setSaving(true);
    try {
      if (editing) await updateAgent(withAuth, editing.id, body);
      else await createAgent(withAuth, body);
      dialog.alert(
        editing ? 'Perubahan tersimpan' : 'Agen tersimpan',
        editing ? `Data ${body.name} sudah diperbarui.` : `${body.name} sudah masuk daftar agen mitra.`,
        [{ text: 'Selesai', onPress: () => navigation.goBack() }],
        { tone: 'primary', label: 'Berhasil', icon: 'checkmark-circle-outline' },
      );
    } catch (e) {
      // pesan backend lebih spesifik, mis. "Layanan transportasi wajib mengisi kendaraan."
      dialog.alert('Gagal menyimpan', e.details?.message || e.message, undefined, { tone: 'danger', label: 'Gagal', icon: 'alert-circle-outline' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      keyboard
      gap={16}
      contentStyle={styles.content}
      header={<HeaderBar title={screenTitle} onBack={() => navigation.goBack()} />}
      footer={<Button title={editing ? 'Simpan perubahan' : 'Simpan agen'} onPress={handleSubmit(save)} loading={saving} testID="btn-save-agent" />}
    >
      <Section title="Informasi agen">
        <CustomInput label="Nama agen" placeholder="mis. Sora Trip Bandung" value={values.name} onChangeText={handleChange('name')} error={errors.name} testID="input-agent-name" />
        <CustomInput label="Nomor WhatsApp" placeholder="0812-2345-6789" value={values.contact} onChangeText={handleChange('contact')} error={errors.contact} keyboardType="phone-pad" maxLength={18} testID="input-agent-contact" />
      </Section>

      <Section title="Layanan">
        <View style={styles.block}>
          <CategoryChips wrap multi items={SERVICE_CHIPS} selected={values.services} onSelect={toggleService} />
          {errors.services ? (
            <AppText variant="caption" color="danger">
              {errors.services}
            </AppText>
          ) : null}
        </View>
        <View style={styles.row}>
          <CustomInput
            style={styles.flex}
            label="Kendaraan"
            placeholder="Mobil"
            value={values.vehicleType}
            onChangeText={handleChange('vehicleType')}
            error={errors.vehicleType}
            editable={hasTransport}
            testID="input-agent-vehicle"
          />
          <CustomInput
            style={styles.flex}
            label="Kapasitas (orang)"
            placeholder="6"
            value={values.groupSize}
            onChangeText={(t) => setValue('groupSize', digits(t))}
            error={errors.groupSize}
            editable={hasTransport}
            keyboardType="number-pad"
            maxLength={2}
            testID="input-agent-capacity"
          />
        </View>
      </Section>

      <Section title="Harga">
        <View style={styles.row}>
          <CustomInput
            style={styles.flex}
            label="Pemandu / hari"
            placeholder="Rp250.000"
            value={values.priceGuide ? formatRupiah(Number(values.priceGuide)) : ''}
            onChangeText={(t) => setValue('priceGuide', digits(t))}
            error={errors.priceGuide}
            editable={hasGuide}
            keyboardType="number-pad"
            testID="input-agent-price-guide"
          />
          <CustomInput
            style={styles.flex}
            label="Transportasi"
            placeholder="Rp450.000"
            value={values.priceTransport ? formatRupiah(Number(values.priceTransport)) : ''}
            onChangeText={(t) => setValue('priceTransport', digits(t))}
            error={errors.priceTransport}
            editable={hasTransport}
            keyboardType="number-pad"
            testID="input-agent-price-transport"
          />
        </View>
        <View style={styles.total}>
          <AppText variant="body" color="textSecondary">
            Total per grup
          </AppText>
          <AppText variant="h3" color="primaryDark" testID="form-price-total">
            {formatRupiah(total)}
          </AppText>
        </View>
      </Section>
    </Screen>
  );
}

export default function AdminTambahAgenScreen(props) {
  const title = props.route?.params?.agentId ? 'Edit Agen' : 'Tambah Agen Wisata';
  return (
    <AdminOnly title={title} navigation={props.navigation}>
      {() => <AgentForm {...props} />}
    </AdminOnly>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: SIDE, paddingTop: 8, paddingBottom: 24 },
  section: { backgroundColor: COLORS.card, borderRadius: 22, padding: 18, gap: 14, ...SHADOW.card },
  row: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1 },
  block: { gap: 8 },
  total: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.border },
});
