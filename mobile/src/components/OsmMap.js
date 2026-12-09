import { useState } from 'react';
import { View, Image, StyleSheet } from 'react-native';
import Svg, { G, Path, Polyline, Circle, Text as SvgText } from 'react-native-svg';
import AppText from './AppText';
import { COLORS } from '../theme/colors';
import { FONTS } from '../theme/typography';
import { RADIUS } from '../theme/spacing';
import { buildViewport, TILE_SIZE } from '../utils/mapTiles';
import { OSM_ATTRIBUTION, OSM_HEADERS, tileUrl } from '../services/OsmService';

// Peta OpenStreetMap statis tanpa library native tambahan (jalan di Expo Go):
// tile 256 px digambar dengan <Image>, lalu garis & penanda digambar dengan react-native-svg di atasnya.
// Zoom & posisi otomatis memuat semua titik. Lebar mengikuti container (responsif).
//   <OsmMap markers={[{ lat, lon, label: '1', color }]} line={[{ lat, lon }, ...]} dashed height={200} />
// marker { pin: true } digambar sebagai map pin (ujung lancip tepat di koordinat), selain itu bulatan.

// Bentuk pin 32×42 dengan ujung di (0, 0); kepala bulat berpusat di (0, -27)
const PIN_PATH = 'M0 0 C-3 -8 -15 -15 -15 -27 A15 15 0 1 1 15 -27 C15 -15 3 -8 0 0 Z';
export default function OsmMap({ markers = [], line = [], dashed = false, height = 200, radius = RADIUS.lg - 4, accessibilityLabel = 'Peta', style }) {
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState(0);

  const valid = (p) => p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon));
  const marks = markers.filter(valid);
  const path = line.filter(valid);
  const all = [...marks, ...path].map((p) => ({ lat: Number(p.lat), lon: Number(p.lon) }));
  const view = width && all.length ? buildViewport(all, width, height) : null;

  return (
    <View
      style={[styles.box, { height, borderRadius: radius }, style]}
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      {!all.length ? (
        <AppText variant="bodySm" color="muted" align="center">
          Koordinat belum tersedia
        </AppText>
      ) : view ? (
        <>
          {view.tiles.map((t) => (
            <Image
              key={t.key}
              source={{ uri: tileUrl(t.z, t.x, t.y), headers: OSM_HEADERS, cache: 'force-cache' }}
              style={[styles.tile, { left: t.left, top: t.top }]}
              onError={() => setFailed((n) => n + 1)}
              fadeDuration={150}
            />
          ))}
          <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
            {path.length > 1 ? (
              <>
                <Polyline points={path.map((p) => view.project(p.lat, p.lon)).map((p) => `${p.x},${p.y}`).join(' ')} stroke={COLORS.white} strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" fill="none" />
                <Polyline
                  points={path.map((p) => view.project(p.lat, p.lon)).map((p) => `${p.x},${p.y}`).join(' ')}
                  stroke={COLORS.primary}
                  strokeWidth={4}
                  strokeDasharray={dashed ? '2 8' : undefined}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  fill="none"
                />
              </>
            ) : null}
            {marks.map((m, i) => {
              const p = view.project(Number(m.lat), Number(m.lon));
              if (m.pin) {
                return (
                  <G key={`p${i}`} x={p.x} y={p.y}>
                    <Circle cx={0} cy={0} r={4} fill="rgba(0,0,0,0.25)" />
                    <Path d={PIN_PATH} fill={m.color || COLORS.primary} stroke={COLORS.white} strokeWidth={2.5} strokeLinejoin="round" />
                    <Circle cx={0} cy={-27} r={6} fill={COLORS.white} />
                  </G>
                );
              }
              return [
                <Circle key={`c${i}`} cx={p.x} cy={p.y} r={14} fill={m.color || COLORS.primary} stroke={COLORS.white} strokeWidth={2.5} />,
                m.label != null ? (
                  <SvgText key={`t${i}`} x={p.x} y={p.y + 4.5} fill={COLORS.white} fontSize={13} fontFamily={FONTS.bold} fontWeight="700" textAnchor="middle">
                    {String(m.label)}
                  </SvgText>
                ) : null,
              ];
            })}
          </Svg>
          <View style={styles.attribution} pointerEvents="none">
            <AppText variant="caption" color="textSecondary" style={styles.attribText}>
              {failed && failed >= view.tiles.length ? 'Peta tidak dapat dimuat · ' : ''}
              {OSM_ATTRIBUTION}
            </AppText>
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', backgroundColor: COLORS.primarySoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tile: { position: 'absolute', width: TILE_SIZE, height: TILE_SIZE },
  attribution: { position: 'absolute', right: 0, bottom: 0, backgroundColor: COLORS.glass, paddingHorizontal: 6, paddingVertical: 2, borderTopLeftRadius: 6 },
  attribText: { fontSize: 10, lineHeight: 13 },
});
