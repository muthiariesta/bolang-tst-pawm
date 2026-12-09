import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Modal, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppText from './AppText';
import IconButton from './IconButton';
import { useLocation } from '../context/LocationContext';
import { buildMapHtml } from '../utils/mapHtml';
import { COLORS } from '../theme/colors';
import { RADIUS, SHADOW } from '../theme/spacing';

// Peta interaktif OpenStreetMap (Leaflet di dalam WebView, jalan di Expo Go):
// • Pratinjau di layar: bisa digeser & dicubit untuk zoom, tombol +/- di kiri atas.
// • Ketuk peta / tombol ⤢ → peta layar penuh di dalam aplikasi (bukan membuka Google Maps).
// • Tombol posisi saya (ikon "locate") → peta terbang ke posisi pengguna (titik biru).
//   <InteractiveMap title="Curug Dago" markers={[{ lat, lon, pin: true }]} line={[...]} dashed height={220} />
// markers: { lat, lon, label?, color?, pin? }  ·  posisi pengguna ditambahkan otomatis bila tersedia.
function MapWebView({ html, webRef, onMessage, testID }) {
  return (
    <WebView
      ref={webRef}
      originWhitelist={['*']}
      source={{ html }}
      onMessage={(e) => {
        try {
          onMessage?.(JSON.parse(e.nativeEvent.data));
        } catch {
          // pesan bukan JSON → abaikan
        }
      }}
      javaScriptEnabled
      domStorageEnabled
      nestedScrollEnabled
      scrollEnabled={false}
      overScrollMode="never"
      setBuiltInZoomControls={false}
      style={styles.web}
      testID={testID}
    />
  );
}

export default function InteractiveMap({ markers = [], line = [], dashed = false, height = 220, radius = RADIUS.lg - 4, title = 'Peta', accessibilityLabel = 'Peta', style }) {
  const location = useLocation();
  const insets = useSafeAreaInsets();
  const [full, setFull] = useState(false);
  const [pendingLocate, setPendingLocate] = useState(false);
  const previewRef = useRef(null);
  const fullRef = useRef(null);

  const user = location.isLive ? location.coords : null;
  const key = JSON.stringify({ markers, line, dashed });
  // HTML dibuat ulang hanya bila titik/garis berubah (posisi pengguna dikirim lewat locate, tanpa memuat ulang)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const html = useMemo(() => buildMapHtml({ markers, line, dashed, user }), [key]);

  const flyTo = (coords) => {
    const js = `window.bolang && window.bolang.locate(${Number(coords.lat)}, ${Number(coords.lon)}); true;`;
    (full ? fullRef : previewRef).current?.injectJavaScript(js);
  };

  const locate = async () => {
    if (location.isLive && location.coords) {
      flyTo(location.coords);
      return;
    }
    // Pop-up izin lokasi (sama dengan saat aplikasi dibuka). Peta layar penuh ditutup dulu karena
    // iOS tidak bisa menampilkan dua modal bertumpuk, lalu dibuka lagi setelah izin diberikan.
    const wasFull = full;
    if (wasFull) {
      setFull(false);
      await new Promise((r) => setTimeout(r, 400)); // tunggu animasi tutup selesai
    }
    const status = await location.ask('peta');
    if (status === 'granted') {
      if (wasFull) setFull(true);
      setPendingLocate(true);
    }
  };

  // izin baru diberikan → tunggu koordinat pertama, lalu terbang ke sana
  useEffect(() => {
    if (pendingLocate && location.isLive && location.coords) {
      setPendingLocate(false);
      flyTo(location.coords);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingLocate, location.isLive, location.coords]);

  const onMessage = (msg) => {
    if (msg?.type === 'tap' && !full) setFull(true);
  };

  return (
    <View style={[styles.box, { height, borderRadius: radius }, style]} accessible={false} accessibilityLabel={accessibilityLabel} testID="interactive-map">
      <MapWebView html={html} webRef={previewRef} onMessage={onMessage} testID="map-preview" />
      <View style={styles.previewTools} pointerEvents="box-none">
        <IconButton name="expand-outline" size={36} iconSize={18} style={styles.tool} onPress={() => setFull(true)} accessibilityLabel={`Buka peta ${title} layar penuh`} testID="map-expand" />
        <IconButton name="locate" size={36} iconSize={18} color={COLORS.info} style={styles.tool} onPress={locate} accessibilityLabel="Posisi saya" testID="map-locate" />
      </View>

      <Modal visible={full} animationType="slide" onRequestClose={() => setFull(false)} statusBarTranslucent navigationBarTranslucent>
        <View style={[styles.fullRoot, { paddingTop: insets.top }]} testID="map-fullscreen">
          <View style={styles.fullHead}>
            <AppText variant="h3" numberOfLines={1} style={styles.flex}>
              {title}
            </AppText>
            <IconButton name="close" tone="clear" iconSize={26} onPress={() => setFull(false)} accessibilityLabel="Tutup peta" testID="map-close" />
          </View>
          <View style={styles.flex}>
            <MapWebView html={html} webRef={fullRef} testID="map-full" />
            <IconButton
              name="locate"
              size={48}
              iconSize={24}
              color={COLORS.info}
              style={[styles.tool, styles.fullLocate, { bottom: 24 + insets.bottom }]}
              onPress={locate}
              accessibilityLabel="Posisi saya"
              testID="map-full-locate"
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', overflow: 'hidden', backgroundColor: COLORS.primarySoft },
  web: { flex: 1, backgroundColor: COLORS.primarySoft },
  flex: { flex: 1 },
  previewTools: { position: 'absolute', top: 10, right: 10, gap: 8 },
  tool: { ...SHADOW.card },
  fullRoot: { flex: 1, backgroundColor: COLORS.background },
  fullHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 20, paddingRight: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: COLORS.border, backgroundColor: COLORS.card },
  fullLocate: { position: 'absolute', right: 16 },
});
