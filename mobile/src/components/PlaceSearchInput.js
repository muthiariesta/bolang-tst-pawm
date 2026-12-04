import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import AppText from './AppText';
import CustomInput from './CustomInput';
import Icon from './Icon';
import { COLORS } from '../theme/colors';
import { MIN_TOUCH } from '../theme/layout';
import { searchLocation } from '../services/OsmService';

const DEBOUNCE_MS = 700; // jaga batas ±1 permintaan/detik ke Nominatim

// Kolom pencarian lokasi: saran lokal (titik populer & Katalog Tempat) muncul langsung,
// lalu hasil OpenStreetMap (Nominatim) menyusul. Daftar saran tampil di bawah input (bukan melayang),
// jadi aman di dalam ScrollView.
//   <PlaceSearchInput label="Titik awal" value={point} onChange={setPoint} localOptions={[{ key, label, subtitle, lat, lon }]} />
export default function PlaceSearchInput({ label, value, onChange, localOptions = [], placeholder = 'Cari lokasi di Bandung Raya', error, remote = true }) {
  const [query, setQuery] = useState(value?.label || '');
  const [open, setOpen] = useState(false);
  const [remoteItems, setRemoteItems] = useState([]);
  const [searching, setSearching] = useState(false);
  const [remoteError, setRemoteError] = useState(false);
  const controllerRef = useRef(null);

  // Nilai dari luar berubah (mis. reset form) → samakan teks
  useEffect(() => {
    if (value?.label && value.label !== query) setQuery(value.label);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.label]);

  const q = query.trim().toLowerCase();
  const localMatches = useMemo(() => {
    const list = q ? localOptions.filter((o) => `${o.label} ${o.subtitle || ''}`.toLowerCase().includes(q)) : localOptions;
    return list.slice(0, 5);
  }, [q, localOptions]);

  useEffect(() => {
    if (!open || !remote || q.length < 3) {
      setRemoteItems([]);
      setSearching(false);
      return undefined;
    }
    setSearching(true);
    setRemoteError(false);
    const timer = setTimeout(async () => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      try {
        const items = await searchLocation(q, controller.signal);
        if (!controller.signal.aborted) setRemoteItems(items);
      } catch {
        if (!controller.signal.aborted) {
          setRemoteItems([]);
          setRemoteError(true);
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [q, open, remote]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const handleText = (text) => {
    setQuery(text);
    setOpen(true);
    if (value) onChange(null); // teks diubah → pilihan lama tidak berlaku lagi
  };

  const pick = (item) => {
    setQuery(item.label);
    setOpen(false);
    onChange({ key: item.key, label: item.label, lat: item.lat, lon: item.lon });
  };

  const clear = () => {
    setQuery('');
    setOpen(true);
    onChange(null);
  };

  const localKeys = new Set(localMatches.map((o) => o.key));
  const items = [...localMatches.map((o) => ({ ...o, source: o.source || 'local' })), ...remoteItems.filter((r) => !localKeys.has(r.key))];

  return (
    <View style={styles.wrap}>
      <CustomInput
        label={label}
        icon="search"
        placeholder={placeholder}
        value={query}
        onChangeText={handleText}
        onFocus={() => setOpen(true)}
        rightIcon={query ? 'close-circle' : undefined}
        onPressRight={query ? clear : undefined}
        error={error}
        hint={value ? `Terpilih: ${value.label}` : undefined}
        returnKeyType="search"
        autoCorrect={false}
        testID="input-titik-awal"
      />
      {open ? (
        <View style={styles.list} accessibilityRole="list">
          {items.map((item) => (
            <Pressable key={item.key} onPress={() => pick(item)} accessibilityRole="button" accessibilityLabel={item.label} style={({ pressed }) => [styles.item, pressed ? styles.pressed : null]}>
              <Icon name={item.source === 'osm' ? 'map-outline' : item.source === 'catalog' ? 'location-outline' : 'navigate-outline'} size={18} color="primaryDark" />
              <View style={styles.flex}>
                <AppText variant="label" numberOfLines={1}>
                  {item.label}
                </AppText>
                {item.subtitle ? (
                  <AppText variant="caption" color="muted" numberOfLines={1}>
                    {item.subtitle}
                  </AppText>
                ) : null}
              </View>
            </Pressable>
          ))}
          {searching ? (
            <View style={styles.status}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <AppText variant="caption" color="muted">
                Mencari di OpenStreetMap...
              </AppText>
            </View>
          ) : null}
          {!searching && remoteError ? (
            <AppText variant="caption" color="muted" style={styles.status}>
              Pencarian OpenStreetMap tidak tersedia, pilih dari saran di atas.
            </AppText>
          ) : null}
          {!searching && !items.length && q ? (
            <AppText variant="caption" color="muted" style={styles.status}>
              {q.length < 3 ? 'Ketik minimal 3 huruf.' : 'Lokasi tidak ditemukan di Bandung Raya.'}
            </AppText>
          ) : null}
          {items.length ? (
            <AppText variant="caption" color="muted" style={styles.attrib}>
              Hasil pencarian © OpenStreetMap contributors
            </AppText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  flex: { flex: 1 },
  list: { borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, minHeight: MIN_TOUCH, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  pressed: { backgroundColor: COLORS.primaryTint },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  attrib: { paddingHorizontal: 14, paddingVertical: 6, textAlign: 'right' },
});
