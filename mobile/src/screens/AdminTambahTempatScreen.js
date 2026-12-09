import { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import AppText from '../components/AppText';
import Button from '../components/Button';
import CategoryChips from '../components/CategoryChips';
import CustomInput from '../components/CustomInput';
import HeaderBar from '../components/HeaderBar';
import Screen from '../components/Screen';
import StateView from '../components/StateView';
import ToggleRow from '../components/ToggleRow';
import useForm from '../hooks/useForm';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { createPlace, updatePlace } from '../services/ApiService';
import { CATEGORIES } from '../data/categories';
import { DAY_KEYS, DAY_LABELS } from '../data/constants';
import { buildOpeningHours, splitOpeningHours } from '../utils/openingHours';
import { toISODate } from '../utils/format';
import { slugify, validatePlace } from '../utils/validators';

const initialValues = () => ({
  name: '',
  id: '',
  lat: '',
  lon: '',
  region_code: '',
  category: 'curug',
  open: '08:00',
  close: '17:00',
  closedDays: [],
  default_visit_min: '60',
  verified_at: toISODate(),
  description: '',
  outdoor: true,
});

// Mode edit: isi form dari data tempat yang sudah ada
const valuesFromPlace = (p) => {
  const { open, close, closedDays } = splitOpeningHours(p.opening_hours);
  return {
    ...initialValues(),
    name: p.name || '',
    id: p.id,
    lat: p.lat != null ? String(p.lat) : '',
    lon: p.lon != null ? String(p.lon) : '',
    region_code: p.region_code || '',
    category: p.category || 'curug',
    open,
    close,
    closedDays,
    default_visit_min: p.default_visit_min ? String(p.default_visit_min) : '60',
    verified_at: p.verified_at || toISODate(),
    description: p.description || '',
    outdoor: p.outdoor !== false,
  };
};

// Figma 16 · Admin — Tambah Tempat (aturan bisnis 9, POST /places dengan JWT admin)
// Dengan route.params.place layar ini menjadi Edit Tempat (PATCH /places/{id}).
export default function AdminTambahTempatScreen({ navigation, route }) {
  const editing = route?.params?.place || null;
  const { isAdmin, withAuth } = useAuth();
  const dialog = useDialog();
  const [idEdited, setIdEdited] = useState(!!editing);
  const [saving, setSaving] = useState(false);
  const { values, errors, handleChange, setValue, handleSubmit, reset } = useForm(editing ? valuesFromPlace(editing) : initialValues(), validatePlace);
  const mixedHours = editing ? splitOpeningHours(editing.opening_hours).mixed : false;
  const screenTitle = editing ? 'Edit Tempat' : 'Tambah Tempat';

  if (!isAdmin) {
    return (
      <View style={styles.root}>
        <HeaderBar title={screenTitle} onBack={() => navigation.goBack()} />
        <StateView empty emptyIcon="lock-closed-outline" emptyTitle="Khusus admin tim" emptyText="Hanya akun berperan admin yang dapat menambah tempat ke Katalog Tempat." />
      </View>
    );
  }

  const onName = (text) => {
    if (editing) return setValue('name', text); // ID tempat lama tidak ikut berubah
    setValue('name', text);
    if (!idEdited) setValue('id', slugify(text));
  };

  const toggleDay = (key) => {
    const set = values.closedDays.includes(key) ? values.closedDays.filter((d) => d !== key) : [...values.closedDays, key];
    setValue('closedDays', set);
  };

  const save = async (v) => {
    const place = {
      id: v.id,
      name: v.name.trim(),
      lat: Number(v.lat),
      lon: Number(v.lon),
      region_code: v.region_code.trim(),
      category: v.category,
      opening_hours: buildOpeningHours({ open: v.open, close: v.close, closedDays: v.closedDays }),
      default_visit_min: Number(v.default_visit_min),
      outdoor: v.outdoor,
      verified_at: v.verified_at,
      ...(v.description.trim() ? { description: v.description.trim() } : {}),
    };
    setSaving(true);
    try {
      if (editing) {
        const { id, verified_at, ...patch } = place; // PATCH tidak menerima id & verified_at
        if (!patch.description) patch.description = null; // deskripsi dikosongkan
        await withAuth(updatePlace, editing.id, patch);
        dialog.alert('Perubahan tersimpan', `Data ${place.name} sudah diperbarui.`, [{ text: 'Selesai', onPress: () => navigation.goBack() }], {
          tone: 'primary',
          label: 'Berhasil',
          icon: 'checkmark-circle-outline',
        });
        return;
      }
      await withAuth(createPlace, place);
      dialog.alert('Tersimpan', `${place.name} sudah masuk Katalog Tempat.`, [
        { text: 'Tambah lagi', style: 'secondary', onPress: () => { reset(initialValues()); setIdEdited(false); } },
        { text: 'Selesai', onPress: () => navigation.goBack() },
      ], { tone: 'primary', label: 'Berhasil', icon: 'checkmark-circle-outline' });
    } catch (e) {
      dialog.alert('Gagal menyimpan', e.message, undefined, { tone: 'danger', label: 'Gagal', icon: 'alert-circle-outline' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      keyboard
      gap={14}
      header={<HeaderBar title={screenTitle} subtitle={editing ? editing.name : 'Katalog Tempat Bandung Raya'} onBack={() => navigation.goBack()} />}
      footer={<Button title={editing ? 'Simpan perubahan' : 'Simpan ke Katalog Tempat'} onPress={handleSubmit(save)} loading={saving} testID="btn-save-place" />}
    >
      <CustomInput label="Nama tempat" placeholder="mis. Curug Cimahi" value={values.name} onChangeText={onName} error={errors.name} />
      <CustomInput
        label="ID tempat"
        value={values.id}
        onChangeText={(t) => {
          setIdEdited(true);
          setValue('id', t.toLowerCase());
        }}
        editable={!editing}
        error={errors.id}
        hint={editing ? 'ID tempat tidak bisa diubah.' : 'Dibuat otomatis dari nama. Tidak bisa diubah setelah disimpan.'}
        autoCapitalize="none"
      />
      <View style={styles.row}>
        <CustomInput style={styles.flex} label="Latitude" placeholder="-6.8179" value={values.lat} onChangeText={handleChange('lat')} error={errors.lat} keyboardType="numbers-and-punctuation" />
        <CustomInput style={styles.flex} label="Longitude" placeholder="107.5503" value={values.lon} onChangeText={handleChange('lon')} error={errors.lon} keyboardType="numbers-and-punctuation" />
      </View>
      <CustomInput label="Kode wilayah (Kemendagri, kecamatan)" placeholder="mis. 32.17.01" value={values.region_code} onChangeText={handleChange('region_code')} error={errors.region_code} keyboardType="numbers-and-punctuation" />

      <View style={styles.block}>
        <AppText variant="label" color="textSecondary">
          Kategori
        </AppText>
        <CategoryChips wrap items={CATEGORIES.map((c) => ({ key: c.key, label: c.label }))} selected={values.category} onSelect={(k) => setValue('category', k)} />
        {errors.category ? (
          <AppText variant="caption" color="danger">
            {errors.category}
          </AppText>
        ) : null}
      </View>

      <View style={styles.row}>
        <CustomInput style={styles.flex} label="Jam buka" placeholder="06:00" value={values.open} onChangeText={handleChange('open')} error={errors.open} keyboardType="numbers-and-punctuation" maxLength={5} />
        <CustomInput style={styles.flex} label="Jam tutup" placeholder="17:00" value={values.close} onChangeText={handleChange('close')} error={errors.close} keyboardType="numbers-and-punctuation" maxLength={5} />
      </View>

      <View style={styles.block}>
        <AppText variant="label" color="textSecondary">
          Tutup pada hari
        </AppText>
        <CategoryChips wrap multi items={DAY_KEYS.map((k) => ({ key: k, label: DAY_LABELS[k] }))} selected={values.closedDays} onSelect={toggleDay} />
        {mixedHours ? (
          <AppText variant="caption" color="muted">
            Jam buka tempat ini berbeda tiap hari. Kalau disimpan, semua hari buka memakai jam di atas.
          </AppText>
        ) : null}
      </View>

      <View style={styles.row}>
        <CustomInput style={styles.flex} label="Lama kunjungan (menit)" value={values.default_visit_min} onChangeText={handleChange('default_visit_min')} error={errors.default_visit_min} keyboardType="number-pad" maxLength={3} />
        <CustomInput style={styles.flex} label="Tanggal verifikasi" editable={!editing} value={values.verified_at} onChangeText={handleChange('verified_at')} error={errors.verified_at} keyboardType="numbers-and-punctuation" maxLength={10} />
      </View>

      <CustomInput label="Deskripsi (opsional)" multiline value={values.description} onChangeText={handleChange('description')} maxLength={400} />

      <ToggleRow title="Ruang terbuka" subtitle="Memicu Risiko Hujan bila peluang hujan ≥ 70%" value={values.outdoor} onValueChange={(v) => setValue('outdoor', v)} testID="toggle-outdoor" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1 },
  block: { gap: 8 },
});
