import { View, StyleSheet } from 'react-native';
import AppText from './AppText';
import CategoryChips from './CategoryChips';
import CustomInput from './CustomInput';
import { AGENT_SERVICES } from '../data/agents';
import { formatRupiah } from '../utils/format';

const digits = (t) => String(t ?? '').replace(/\D/g, '');

export default function AgentBusinessForm({ values, errors = {}, onChange, editable = true }) {
  const hasGuide = values.services.includes('pemandu');
  const hasTransport = values.services.includes('transportasi');
  const set = (key) => (value) => onChange?.(key, value);
  const toggleService = (key) => {
    if (!editable) return;
    const next = values.services.includes(key) ? values.services.filter((s) => s !== key) : [...values.services, key];
    onChange?.('services', next);
  };
  const money = (v) => (v ? formatRupiah(Number(v)) : '');

  return (
    <View style={styles.form}>
      <CustomInput label="Nama usaha" placeholder="mis. Sora Trip Bandung" value={values.name} onChangeText={set('name')} error={errors.name} plainReadonly={!editable} editable={editable} testID="input-business-name" />
      <CustomInput
        label="Nomor WhatsApp usaha"
        placeholder="0812-2345-6789"
        value={values.contact}
        onChangeText={set('contact')}
        error={errors.contact}
        plainReadonly={!editable} editable={editable}
        keyboardType="phone-pad"
        maxLength={18}
        testID="input-business-contact"
      />
      <View style={styles.block}>
        <AppText variant="label" color="textSecondary">
          Layanan
        </AppText>
        <CategoryChips wrap multi padded={false} items={AGENT_SERVICES} selected={values.services} onSelect={toggleService} />
        {errors.services ? (
          <AppText variant="caption" color="danger">
            {errors.services}
          </AppText>
        ) : null}
      </View>
      <View style={styles.row}>
        <CustomInput style={styles.flex} label="Kendaraan" placeholder="Mobil" value={values.vehicleType} onChangeText={set('vehicleType')} error={errors.vehicleType} plainReadonly={!editable} editable={editable && hasTransport} testID="input-business-vehicle" />
        <CustomInput
          style={styles.flex}
          label="Kapasitas"
          placeholder="6 orang"
          value={values.groupSize ? (editable ? values.groupSize : `${values.groupSize} orang`) : ''}
          onChangeText={(t) => onChange?.('groupSize', digits(t))}
          error={errors.groupSize}
          plainReadonly={!editable} editable={editable && hasTransport}
          keyboardType="number-pad"
          maxLength={2}
          testID="input-business-capacity"
        />
      </View>
      <View style={styles.row}>
        <CustomInput
          style={styles.flex}
          label="Tarif pemandu / jam"
          placeholder="Rp30.000"
          value={money(values.priceGuide)}
          onChangeText={(t) => onChange?.('priceGuide', digits(t))}
          error={errors.priceGuide}
          plainReadonly={!editable} editable={editable && hasGuide}
          keyboardType="number-pad"
          testID="input-business-price-guide"
        />
        <CustomInput
          style={styles.flex}
          label="Tarif transportasi / jam"
          placeholder="Rp50.000"
          value={money(values.priceTransport)}
          onChangeText={(t) => onChange?.('priceTransport', digits(t))}
          error={errors.priceTransport}
          plainReadonly={!editable} editable={editable && hasTransport}
          keyboardType="number-pad"
          testID="input-business-price-transport"
        />
      </View>
      <CustomInput
        label="Minimal jam per hari"
        placeholder="4 jam"
        value={values.minHours ? (editable ? values.minHours : `${values.minHours} jam`) : ''}
        onChangeText={(t) => onChange?.('minHours', digits(t))}
        error={errors.minHours}
        plainReadonly={!editable} editable={editable}
        keyboardType="number-pad"
        maxLength={2}
        hint={editable ? 'Hari yang lebih pendek tetap dihitung sebesar minimal jam ini.' : undefined}
        testID="input-business-min-hours"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 14 },
  block: { gap: 8 },
  row: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1 },
});
