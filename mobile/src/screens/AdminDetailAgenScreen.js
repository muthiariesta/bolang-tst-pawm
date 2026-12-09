import { View, ScrollView, Pressable, Linking, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import AdminOnly from '../components/AdminOnly';
import AgentAvatar from '../components/AgentAvatar';
import AppText from '../components/AppText';
import HeaderBar from '../components/HeaderBar';
import Icon from '../components/Icon';
import IconBox from '../components/IconBox';
import IconButton from '../components/IconButton';
import StateView from '../components/StateView';
import useResponsive from '../hooks/useResponsive';
import { useDialog } from '../context/DialogContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { deleteAgent, useAdminAgents } from '../services/agentStore';
import { formatWhatsapp } from '../data/agents';
import { formatRupiah } from '../utils/format';
import { ROUTES } from '../navigation/routes';
import { COLORS, PALETTE } from '../theme/colors';
import { SHADOW } from '../theme/spacing';
import { MAX_WIDTH } from '../theme/layout';

const BG_HEIGHT = 230; // latar gradasi di belakang kartu profil

const SIDE = 24; // margin kiri-kanan (sedikit lebih lebar dari gutter standar)

// Baris info: ikon dalam kotak hijau, label kecil di atas, nilai di bawah
function InfoRow({ icon, label, value, last = false, testID }) {
  return (
    <View style={[styles.infoRow, last ? null : styles.infoDivider]} testID={testID}>
      <IconBox name={icon} size={40} iconSize={20} radius={12} />
      <View style={styles.flex}>
        <AppText variant="caption" color="muted">
          {label}
        </AppText>
        <AppText variant="title" numberOfLines={1}>
          {value}
        </AppText>
      </View>
    </View>
  );
}

// Figma 68 · Admin — Detail Agen (edit & hapus) + 69 · Dialog Hapus Agen. Dibuka dari Jelajahi tab Agen.
// Isinya mengikuti data yang diisi di form Tambah/Edit Agen: nama, WhatsApp, layanan,
// kendaraan, kapasitas, harga pemandu, dan harga transportasi. Data dari GET /admin/agents,
// hapus lewat DELETE /admin/agents/{id}.
function DetailAgen({ navigation, route }) {
  const agentId = route?.params?.agentId;
  const { withAuth } = useAuth();
  const { agents, loading, error, refetch } = useAdminAgents();
  const agent = agents.find((a) => a.id === agentId) || null;
  const dialog = useDialog();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { width } = useResponsive();

  if (!agent) {
    return (
      <View style={styles.root}>
        <HeaderBar title="Detail Agen" onBack={() => navigation.goBack()} />
        {loading ? (
          <StateView loading />
        ) : error ? (
          <StateView error={error} onRetry={refetch} />
        ) : (
          <StateView empty emptyIcon="briefcase-outline" emptyTitle="Agen tidak ditemukan" emptyText="Agen ini mungkin sudah dihapus." />
        )}
      </View>
    );
  }

  const hasGuide = agent.services?.includes('pemandu');
  const hasTransport = agent.services?.includes('transportasi');
  const whatsapp = agent.whatsapp;
  const services = [hasGuide ? 'Pemandu' : null, hasTransport ? 'Transportasi' : null].filter(Boolean).join(' & ') || 'Belum ada layanan';
  const { priceGuide, priceTransport, priceGroup: total } = agent;
  const perPerson = agent.groupSize ? Math.round(total / agent.groupSize) : null;
  const edit = () => navigation.navigate(ROUTES.ADMIN_TAMBAH_AGEN, { agentId: agent.id });

  const contact = () => {
    if (whatsapp) {
      Linking.openURL(`https://wa.me/${whatsapp}`).catch(() => {});
      return;
    }
    dialog.alert('Kontak belum tersedia', `${agent.name} belum punya nomor WhatsApp. Tambahkan lewat Edit agen.`, undefined, {
      tone: 'primary',
      label: 'Info',
      icon: 'chatbubble-outline',
    });
  };

  // Figma 69: dialog merah "Hapus agen ini?"
  const confirmDelete = () =>
    dialog.alert(
      'Hapus agen ini?',
      `${agent.name} akan dihapus dari daftar agen dan tidak lagi tampil di tawaran agen pada Buat Itinerary.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus agen',
          style: 'destructive',
          onPress: async () => {
            const name = agent.name;
            try {
              await deleteAgent(withAuth, agent.id);
              toast.show({ tone: 'remove', message: 'Agen dihapus', detail: name });
              navigation.goBack();
            } catch (e) {
              dialog.alert('Gagal menghapus', e.message, undefined, { tone: 'danger', label: 'Gagal', icon: 'alert-circle-outline' });
            }
          },
        },
      ],
      { tone: 'danger' },
    );

  return (
    <View style={styles.root}>
      <Svg width={width} height={BG_HEIGHT + insets.top} style={styles.bg} pointerEvents="none">
        <Defs>
          <LinearGradient id="agentBg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={PALETTE.green100} />
            <Stop offset="1" stopColor={PALETTE.rainBg} />
          </LinearGradient>
        </Defs>
        <Rect width={width} height={BG_HEIGHT + insets.top} fill="url(#agentBg)" />
      </Svg>

      <View style={[styles.topBar, { paddingTop: insets.top + 6, paddingHorizontal: SIDE }]}>
        <IconButton name="chevron-back" onPress={() => navigation.goBack()} accessibilityLabel="Kembali" style={styles.roundBtn} />
        <View style={styles.flex} />
        <IconButton name="pencil" set="mci" iconSize={20} color="primaryDark" onPress={edit} accessibilityLabel="Edit agen" style={styles.roundBtn} testID="btn-edit-agent" />
        <IconButton name="trash-can-outline" set="mci" iconSize={20} color="danger" onPress={confirmDelete} accessibilityLabel="Hapus agen" style={styles.roundBtn} testID="btn-delete-agent" />
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingHorizontal: SIDE }]} showsVerticalScrollIndicator={false}>
        <View style={styles.inner}>
          <View style={[styles.card, styles.profile]}>
            <AgentAvatar agent={agent} size={84} radius={28} textVariant="h1" />
            <AppText variant="h2" numberOfLines={2} align="center">
              {agent.name}
            </AppText>
            <AppText variant="bodySm" color="textSecondary" align="center">
              {services}
            </AppText>
          </View>

          <View style={[styles.card, styles.section]}>
            <AppText variant="h3">Layanan & kontak</AppText>
            <View>
              {hasGuide ? <InfoRow icon="person-outline" label="Pemandu" value={`${formatRupiah(priceGuide)} / hari`} testID="info-guide" /> : null}
              {hasTransport ? (
                <InfoRow icon="car-outline" label={`Transportasi${agent.vehicleType ? ` · ${agent.vehicleType.toLowerCase()}` : ''}`} value={formatRupiah(priceTransport)} testID="info-transport" />
              ) : null}
              {hasTransport && agent.groupSize ? <InfoRow icon="people-outline" label="Kapasitas" value={`${agent.groupSize} orang`} testID="info-capacity" /> : null}
              <InfoRow icon="logo-whatsapp" label="WhatsApp" value={formatWhatsapp(whatsapp) || 'Belum ada'} last testID="info-whatsapp" />
            </View>
          </View>

          {/* Ringkasan harga dari isian harga pemandu + transportasi */}
          <View style={[styles.card, styles.section]}>
            <AppText variant="h3">Ringkasan harga</AppText>
            <View style={styles.priceRow}>
              <AppText variant="body" color="textSecondary">
                Total per grup
              </AppText>
              <AppText variant="h3" color="primaryDark" testID="price-total">
                {formatRupiah(total)}
              </AppText>
            </View>
            {perPerson != null ? (
              <View style={styles.priceRow}>
                <AppText variant="body" color="textSecondary">{`Per orang (${agent.groupSize} orang)`}</AppText>
                <AppText variant="title">{formatRupiah(perPerson)}</AppText>
              </View>
            ) : null}
            <AppText variant="caption" color="muted">
              Belum termasuk tiket masuk tempat wisata.
            </AppText>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.cta, { paddingBottom: Math.max(insets.bottom, 14) + 14, paddingHorizontal: SIDE }]}>
        <View style={styles.ctaInner}>
          <Pressable onPress={contact} style={({ pressed }) => [styles.btn, styles.btnGhost, pressed ? styles.pressed : null]} accessibilityRole="button" testID="btn-contact-agent">
            <Icon name="chatbubble-outline" size={18} color="primaryDark" />
            <AppText variant="button" color="primaryDark">
              Hubungi
            </AppText>
          </Pressable>
          <Pressable onPress={edit} style={({ pressed }) => [styles.btn, styles.btnPrimary, pressed ? styles.pressed : null]} accessibilityRole="button" testID="btn-edit-agent-cta">
            <Icon name="pencil-outline" size={18} color="white" />
            <AppText variant="button" color="white">
              Edit agen
            </AppText>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export default function AdminDetailAgenScreen(props) {
  return (
    <AdminOnly title="Detail Agen" navigation={props.navigation}>
      {() => <DetailAgen {...props} />}
    </AdminOnly>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  bg: { position: 'absolute', top: 0, left: 0 },
  flex: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 16 },
  roundBtn: { backgroundColor: COLORS.card, ...SHADOW.card },
  content: { paddingBottom: 32 },
  inner: { gap: 16, width: '100%', maxWidth: MAX_WIDTH.form, alignSelf: 'center' },
  card: { backgroundColor: COLORS.card, ...SHADOW.card },
  profile: { borderRadius: 24, paddingHorizontal: 20, paddingVertical: 28, alignItems: 'center', gap: 10 },
  section: { borderRadius: 22, padding: 20, gap: 14 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  infoDivider: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  pressed: { opacity: 0.85 },
  cta: { backgroundColor: COLORS.card, paddingTop: 14, ...SHADOW.nav },
  ctaInner: { flexDirection: 'row', gap: 10, width: '100%', maxWidth: MAX_WIDTH.form, alignSelf: 'center' },
  btn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 15, paddingHorizontal: 16, borderRadius: 16 },
  btnGhost: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.primaryTint },
  btnPrimary: { backgroundColor: COLORS.primary, ...SHADOW.button },
});
