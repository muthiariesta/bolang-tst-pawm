import { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import AgentOfferCard from '../components/AgentOfferCard';
import AppText from '../components/AppText';
import Avatar from '../components/Avatar';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Card from '../components/Card';
import HeaderBar from '../components/HeaderBar';
import InfoNote from '../components/InfoNote';
import MenuItem from '../components/MenuItem';
import Screen from '../components/Screen';
import Segmented from '../components/Segmented';
import useApi from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../context/PlanContext';
import { useDialog } from '../context/DialogContext';
import { USE_DUMMY, getMyAgent, getMyAgentApplication } from '../services/ApiService';
import { onApplicationsChanged } from '../utils/appEvents';
import { APP_INFO } from '../data/constants';
import { ROUTES } from '../navigation/routes';

const MODES = [
  { key: 'wisatawan', label: 'Wisatawan' },
  { key: 'agen', label: 'Agen' },
];

export default function ProfilScreen({ navigation }) {
  const { user, isLoggedIn, isAdmin, isAgent, mode, setMode, withAuth, refreshUser, logout } = useAuth();
  const plan = usePlan();
  const dialog = useDialog();

  const handleLogout = async () => {
    await logout();
    plan.clear();
    const rootNav = navigation.getParent() ?? navigation;
    rootNav.reset({ index: 0, routes: [{ name: ROUTES.ONBOARDING }] });
  };

  const confirmLogout = () =>
    dialog.alert('Keluar dari akun?', '', [
      { text: 'Batal', style: 'cancel' },
      { text: 'Keluar', style: 'destructive', onPress: handleLogout },
    ], { tone: 'danger' });

  const canApply = isLoggedIn && !isAdmin && !isAgent;
  const application = useApi(() => (canApply ? withAuth(getMyAgentApplication) : Promise.resolve(null)), [canApply]);
  const business = useApi(() => (isAgent ? withAuth(getMyAgent) : Promise.resolve(null)), [isAgent]);
  const app = application.data;
  const { refetch: refetchApplication } = application;
  useEffect(() => onApplicationsChanged(() => refetchApplication()), [refetchApplication]);
  useEffect(() => navigation.addListener?.('focus', () => refetchApplication()), [navigation, refetchApplication]);
  // Disetujui admin: ambil ulang akun supaya peran agen (user.agent_id) aktif
  useEffect(() => {
    if (app?.status === 'disetujui' && !isAgent) refreshUser().catch(() => {});
  }, [app?.status, isAgent, refreshUser]);

  const roleLabel = isAdmin ? 'Admin' : isAgent ? 'Wisatawan, Agen' : 'Wisatawan';
  const openApply = () => navigation.navigate(ROUTES.AJUKAN_AGEN, app?.status === 'ditolak' ? { previous: app } : undefined);

  const applicationBlock = !canApply ? null : !app ? (
    application.loading ? null : (
      <AgentOfferCard tag="Mitra agen" title="Punya usaha jasa wisata?" text="Daftar jadi mitra agen dan terima pesanan dari wisatawan." ctaLabel="Ajukan jadi agen" onPress={openApply} testID="become-agent" />
    )
  ) : app.status === 'menunggu' ? (
    <InfoNote tone="amber" icon="shield-checkmark-outline">
      {`Pengajuan ${app.name} sedang ditinjau admin, biasanya 1-2 hari kerja. Kamu akan dapat notifikasi setelah ada keputusan.`}
    </InfoNote>
  ) : app.status === 'ditolak' ? (
    <InfoNote tone="red" icon="alert-circle-outline" action={<Button title="Ajukan ulang" size="sm" variant="outline" onPress={openApply} testID="btn-reapply" />}>
      {`Pengajuan ${app.name} ditolak admin. Alasan: ${app.reason || 'tidak disebutkan'}. Perbaiki datanya lalu ajukan ulang.`}
    </InfoNote>
  ) : null;

  const accountInfo = () =>
    dialog.alert('Akun & keamanan', 'Sesi login berlaku 1 jam dan disimpan aman di perangkat. Kata sandi disimpan sebagai hash bcrypt di server.', undefined, { tone: 'lokasi', label: '', icon: '' });

  return (
    <Screen header={<HeaderBar large title="Profil" />} gap={12}>
      {isLoggedIn ? (
        <Card elevated padding={14} radius={20}>
          <View style={styles.user}>
            <Avatar name={user?.name} size={58} />
            <View style={styles.flex}>
              <AppText variant="h3" numberOfLines={1}>
                {user?.name || 'Pengguna Bolang'}
              </AppText>
              <AppText variant="bodySm" color="muted" numberOfLines={1}>
                {user?.email}
              </AppText>
            </View>
            <Badge label={roleLabel} tone={isAdmin ? 'amber' : 'purple'} />
          </View>
        </Card>
      ) : (
        <Card elevated padding={16} radius={20}>
          <View style={styles.guest}>
            <Avatar size={58} />
            <AppText variant="h3">Kamu belum masuk</AppText>
            <AppText variant="bodySm" color="textSecondary" align="center">
              Masuk untuk menyimpan itinerary dan membagikannya sebagai template.
            </AppText>
            <View style={styles.guestActions}>
              <View style={styles.flex}>
                <Button title="Masuk" size="sm" onPress={() => navigation.navigate(ROUTES.AUTH, { mode: 'login' })} />
              </View>
              <View style={styles.flex}>
                <Button title="Daftar" size="sm" variant="secondary" onPress={() => navigation.navigate(ROUTES.AUTH, { mode: 'daftar' })} />
              </View>
            </View>
          </View>
        </Card>
      )}

      {isAgent ? (
        <Card elevated padding={14} radius={20}>
          <View style={styles.modeRow}>
            <AppText variant="title" style={styles.flex}>
              Mode
            </AppText>
            <Segmented pill options={MODES} value={mode} onChange={setMode} />
          </View>
        </Card>
      ) : null}
      {isAgent && mode === 'agen' ? (
        <MenuItem
          icon="briefcase-outline"
          tone="blue"
          title={`Data usaha: ${business.data?.name || '…'}`}
          onPress={() => navigation.navigate(ROUTES.AJUKAN_AGEN, { view: 'agent' })}
          testID="menu-business"
        />
      ) : null}
      {applicationBlock}
      {isLoggedIn ? <MenuItem icon="shield-checkmark-outline" tone="blue" title="Akun & keamanan" onPress={accountInfo} /> : null}
      <MenuItem icon="help-circle-outline" tone="neutral" title="Bantuan & tentang" onPress={() => navigation.navigate(ROUTES.TENTANG)} />

      {isLoggedIn ? <Button title="Keluar" variant="danger" icon="log-out-outline" onPress={confirmLogout} /> : null}

      <AppText variant="caption" color="muted" align="center">
        {`${APP_INFO.name} v${APP_INFO.version}${USE_DUMMY ? ' · mode dummy' : ''}`}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  user: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  guest: { alignItems: 'center', gap: 8 },
  guestActions: { flexDirection: 'row', gap: 10, alignSelf: 'stretch', marginTop: 6 },
  flex: { flex: 1 },
  modeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});