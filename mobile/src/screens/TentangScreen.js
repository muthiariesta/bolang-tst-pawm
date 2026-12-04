import { View, Linking, StyleSheet } from 'react-native';
import AppText from '../components/AppText';
import Button from '../components/Button';
import Card from '../components/Card';
import HeaderBar from '../components/HeaderBar';
import Illustration from '../components/Illustration';
import InfoNote from '../components/InfoNote';
import MenuItem from '../components/MenuItem';
import Screen from '../components/Screen';
import useApi from '../hooks/useApi';
import { health, USE_DUMMY } from '../services/ApiService';
import { APP_INFO } from '../data/constants';
import { COLORS } from '../theme/colors';

// Bantuan & tentang (latihan Modul 5: layar "Tentang" berisi nama & NIM)
export default function TentangScreen({ navigation }) {
  const status = useApi(() => health(), []);
  const serverOk = status.data?.status === 'ok';

  return (
    <Screen header={<HeaderBar title="Bantuan & tentang" onBack={() => navigation.goBack()} />} gap={14}>
      <View style={styles.hero}>
        <Illustration maxWidth={170} widthRatio={0.42} />
        <AppText variant="h2">{APP_INFO.name}</AppText>
        <AppText variant="bodySm" color="textSecondary" align="center">
          {`Aplikasi mobile untuk microservice ${APP_INFO.service}: penyusun itinerary wisata N hari di Bandung Raya. Versi ${APP_INFO.version}.`}
        </AppText>
      </View>

      <AppText variant="h3">Tim</AppText>
      {APP_INFO.team.map((m) => (
        <MenuItem key={m.nim} icon="person-outline" tone="purple" title={m.name} subtitle={`${m.nim} · ${m.role}`} right={null} />
      ))}

      <AppText variant="h3">Status layanan</AppText>
      <Card padding={14}>
        <View style={styles.statusRow}>
          <View style={[styles.dot, { backgroundColor: status.loading ? COLORS.muted : serverOk ? COLORS.primary : COLORS.danger }]} />
          <AppText variant="body" style={styles.flex}>
            {status.loading ? 'Memeriksa server…' : serverOk ? `Server aktif · ${status.data.version || ''}` : 'Server tidak terjangkau'}
          </AppText>
          <Button title="Cek ulang" size="sm" variant="outline" onPress={status.reload} />
        </View>
      </Card>
      {USE_DUMMY ? <InfoNote tone="amber">Mode dummy aktif: data berasal dari aplikasi, bukan dari server.</InfoNote> : null}

      <Button title="Dokumentasi API (Swagger)" variant="secondary" icon="document-text-outline" onPress={() => Linking.openURL(APP_INFO.apiDocs)} />
      <AppText variant="caption" color="muted" align="center">
        II3160 Teknologi Sistem Terintegrasi × II3140 Pengembangan Aplikasi Web dan Mobile · ITB 2026
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: 8 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  flex: { flex: 1 },
});
