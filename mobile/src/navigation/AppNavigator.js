import { useCallback, useEffect, useState } from 'react';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import * as SplashScreen from 'expo-splash-screen';
import AdminAddMenu from '../components/AdminAddMenu';
import FabTabBar from '../components/FabTabBar';
import LocationPermissionModal from '../components/LocationPermissionModal';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../context/PlanContext';
import { COLORS } from '../theme/colors';
import { ROUTES } from './routes';

import OnboardingScreen from '../screens/OnboardingScreen';
import AuthScreen from '../screens/AuthScreen';
import JelajahiScreen from '../screens/JelajahiScreen';
import RencanaSayaScreen from '../screens/RencanaSayaScreen';
import TemplateScreen from '../screens/TemplateScreen';
import ProfilScreen from '../screens/ProfilScreen';
import DetailTempatScreen from '../screens/DetailTempatScreen';
import DetailKulinerScreen from '../screens/DetailKulinerScreen';
import BuatItineraryScreen from '../screens/BuatItineraryScreen';
import MenyusunScreen from '../screens/MenyusunScreen';
import DetailItineraryScreen from '../screens/DetailItineraryScreen';
import UsulanPenggantiScreen from '../screens/UsulanPenggantiScreen';
import AdminTambahTempatScreen from '../screens/AdminTambahTempatScreen';
import AdminTambahAgenScreen from '../screens/AdminTambahAgenScreen';
import AdminDetailAgenScreen from '../screens/AdminDetailAgenScreen';
import PilihAgenScreen from '../screens/PilihAgenScreen';
import TentangScreen from '../screens/TentangScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

// Komponen Figma "Nav/BottomBar-FAB": Jelajahi | Rencana | (+) | Template | Profil
const TAB_ICONS = {
  [ROUTES.JELAJAHI]: ['compass', 'compass-outline'],
  [ROUTES.RENCANA]: ['calendar', 'calendar-outline'],
  [ROUTES.TEMPLATE]: ['reader', 'reader-outline'],
  [ROUTES.PROFIL]: ['person', 'person-outline'],
};

const navTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, primary: COLORS.primary, background: COLORS.background, card: COLORS.card, text: COLORS.text, border: COLORS.border },
};

function MainTabs({ navigation }) {
  const { count } = usePlan();
  const { isAdmin } = useAuth();
  // Admin: tombol + membuka pilihan "Tempat baru" / "Agen wisata" (Figma 64)
  const [addOpen, setAddOpen] = useState(false);
  const closeAdd = useCallback(() => setAddOpen(false), []);
  const pickAdd = useCallback(
    (key) => {
      setAddOpen(false);
      navigation.navigate(key === 'agen' ? ROUTES.ADMIN_TAMBAH_AGEN : ROUTES.ADMIN_TAMBAH_TEMPAT);
    },
    [navigation],
  );
  useEffect(() => {
    if (!isAdmin) setAddOpen(false);
  }, [isAdmin]);
  return (
    <Tab.Navigator
      screenOptions={{ headerShown: false }}
      screenListeners={isAdmin ? { tabPress: closeAdd } : undefined}
      // Tombol + di tengah: wisatawan → Buat Itinerary (badge = jumlah tempat terpilih),
      // admin → menu pilihan Tambah Tempat / Tambah Agen. Menu digambar sebelum tab bar
      // agar tab bar (dan tombol ×) tetap di atasnya.
      tabBar={(props) =>
        isAdmin ? (
          <>
            <AdminAddMenu visible={addOpen} onClose={closeAdd} onSelect={pickAdd} />
            <FabTabBar {...props} icons={TAB_ICONS} fabLabel="Tambah" fabOpen={addOpen} onFabPress={() => setAddOpen((o) => !o)} />
          </>
        ) : (
          <FabTabBar {...props} icons={TAB_ICONS} fabBadge={count} onFabPress={() => navigation.navigate(ROUTES.BUAT_ITINERARY)} />
        )
      }
    >
      <Tab.Screen name={ROUTES.JELAJAHI} component={JelajahiScreen} />
      <Tab.Screen name={ROUTES.RENCANA} component={RencanaSayaScreen} />
      <Tab.Screen name={ROUTES.TEMPLATE} component={TemplateScreen} />
      <Tab.Screen name={ROUTES.PROFIL} component={ProfilScreen} />
    </Tab.Navigator>
  );
}

// Stack utama: Tab (Main) → layar detail menutupi tab bar.
export default function AppNavigator({ fontsLoaded }) {
  const { ready, token, isAdmin } = useAuth();
  const appReady = ready && fontsLoaded;

  useEffect(() => {
    if (appReady) SplashScreen.hideAsync().catch(() => {});
  }, [appReady]);

  if (!appReady) return null; // splash screen masih tampil

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator
        // Sudah login → langsung ke tab. Belum login (baru pasang / habis keluar) → Onboarding.
        initialRouteName={token ? ROUTES.MAIN : ROUTES.ONBOARDING}
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: COLORS.background }, animation: 'slide_from_right' }}
      >
        <Stack.Screen name={ROUTES.ONBOARDING} component={OnboardingScreen} options={{ animation: 'fade' }} />
        <Stack.Screen name={ROUTES.MAIN} component={MainTabs} options={{ animation: 'fade' }} />
        <Stack.Screen name={ROUTES.AUTH} component={AuthScreen} options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name={ROUTES.DETAIL_TEMPAT} component={DetailTempatScreen} />
        <Stack.Screen name={ROUTES.DETAIL_KULINER} component={DetailKulinerScreen} />
        <Stack.Screen name={ROUTES.BUAT_ITINERARY} component={BuatItineraryScreen} />
        <Stack.Screen name={ROUTES.MENYUSUN} component={MenyusunScreen} options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name={ROUTES.DETAIL_ITINERARY} component={DetailItineraryScreen} />
        <Stack.Screen
          name={ROUTES.USULAN_PENGGANTI}
          component={UsulanPenggantiScreen}
          options={{ presentation: 'transparentModal', animation: 'slide_from_bottom', contentStyle: { backgroundColor: 'transparent' } }}
        />
        <Stack.Screen name={ROUTES.PILIH_AGEN} component={PilihAgenScreen} />
        {/* Layar admin hanya didaftarkan untuk akun admin: akun lain tidak bisa membukanya sama sekali.
            Setiap layar juga punya penjaga sendiri (AdminOnly) sebagai lapis kedua. */}
        {isAdmin ? (
          <Stack.Group>
            <Stack.Screen name={ROUTES.ADMIN_TAMBAH_TEMPAT} component={AdminTambahTempatScreen} />
            <Stack.Screen name={ROUTES.ADMIN_TAMBAH_AGEN} component={AdminTambahAgenScreen} />
            <Stack.Screen name={ROUTES.ADMIN_DETAIL_AGEN} component={AdminDetailAgenScreen} />
          </Stack.Group>
        ) : null}
        <Stack.Screen name={ROUTES.TENTANG} component={TentangScreen} />
      </Stack.Navigator>
      {/* Muncul sekali setelah splash screen: minta izin lokasi untuk jarak real-time */}
      <LocationPermissionModal />
    </NavigationContainer>
  );
}