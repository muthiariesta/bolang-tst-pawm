import { View, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppText from './AppText';
import Icon from './Icon';
import { COLORS } from '../theme/colors';
import { FONTS } from '../theme/typography';
import { SHADOW } from '../theme/spacing';
import { MIN_TOUCH } from '../theme/layout';

// Komponen Figma "Nav/BottomBar-FAB": 4 tab + tombol bulat "+" di tengah (Buat Itinerary).
// Dipakai sebagai `tabBar` Bottom Tab Navigator. Badge di FAB = jumlah tempat terpilih.
//   <Tab.Navigator tabBar={(props) => <FabTabBar {...props} icons={...} onFabPress={...} fabBadge={count} />}>
// fabOpen (khusus admin, Figma 64): tombol berubah jadi × dengan label "Tutup" saat menu pilihan terbuka.
export default function FabTabBar({ state, descriptors, navigation, icons, onFabPress, fabBadge, fabLabel = 'Buat itinerary', fabOpen = false }) {
  const insets = useSafeAreaInsets();
  const routes = state.routes;
  const half = Math.ceil(routes.length / 2);

  const renderTab = (route, index) => {
    const focused = state.index === index;
    const { options } = descriptors[route.key];
    const label = options.title ?? route.name;
    const color = focused ? COLORS.primaryDark : COLORS.muted;
    const onPress = () => {
      const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
    };
    return (
      <Pressable
        key={route.key}
        onPress={onPress}
        style={styles.tab}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={label}
        testID={`tabbar-${route.name}`}
      >
        <Icon name={icons[route.name][focused ? 0 : 1]} size={22} color={color} />
        <AppText style={[styles.label, { color }]}>{label}</AppText>
      </Pressable>
    );
  };

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {routes.slice(0, half).map((r, i) => renderTab(r, i))}
      <View style={styles.fabSlot}>
        <Pressable
          onPress={onFabPress}
          style={({ pressed }) => [styles.fab, fabOpen ? styles.fabOpen : null, pressed ? styles.pressed : null]}
          accessibilityRole="button"
          accessibilityLabel={fabOpen ? 'Tutup' : fabLabel}
          accessibilityState={fabOpen ? { expanded: true } : undefined}
          testID="tabbar-fab"
        >
          <Icon name={fabOpen ? 'close' : 'add'} size={fabOpen ? 28 : 30} color={COLORS.white} />
          {fabBadge ? (
            <View style={styles.badge}>
              <AppText style={styles.badgeText}>{fabBadge > 9 ? '9+' : fabBadge}</AppText>
            </View>
          ) : null}
        </Pressable>
        {fabOpen ? <AppText style={[styles.label, styles.fabLabel]}>Tutup</AppText> : null}
      </View>
      {routes.slice(half).map((r, i) => renderTab(r, i + half))}
    </View>
  );
}

const FAB = 60;

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'flex-end', backgroundColor: COLORS.card, paddingTop: 8, ...SHADOW.nav },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: MIN_TOUCH + 4 },
  label: { fontFamily: FONTS.medium, fontSize: 11, lineHeight: 14 },
  fabSlot: { width: FAB + 24, alignItems: 'center' },
  fab: {
    width: FAB,
    height: FAB,
    borderRadius: FAB / 2,
    marginTop: -FAB / 2 - 6,
    marginBottom: 4,
    backgroundColor: COLORS.primaryDeep,
    borderWidth: 4,
    borderColor: COLORS.card,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.float,
  },
  // terbuka: tombol naik sedikit agar label "Tutup" sejajar label tab (tinggi slot = tinggi tab)
  fabOpen: { marginTop: -32, marginBottom: 2 },
  fabLabel: { color: COLORS.primaryDark, marginBottom: 4 },
  pressed: { opacity: 0.85 },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: COLORS.accent, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: FONTS.semibold, fontSize: 11, lineHeight: 14, color: COLORS.white },
});
