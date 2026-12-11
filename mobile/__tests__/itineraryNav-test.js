import { Text, Pressable } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { ROUTES } from '../src/navigation/routes';
import { openItineraryFresh, backToItinerary } from '../src/navigation/itineraryNav';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const Simple = ({ route, navigation }) => (
  <>
    <Text>{`layar ${route.name}`}</Text>
    <Pressable onPress={() => openItineraryFresh(navigation, { id: 'it-baru' })} testID={`fresh-${route.name}`} />
    <Pressable onPress={() => backToItinerary(navigation, { id: 'it1' })} testID={`back-${route.name}`} />
  </>
);
const Tabs = () => (
  <Tab.Navigator>
    <Tab.Screen name={ROUTES.JELAJAHI} component={Simple} />
    <Tab.Screen name={ROUTES.RENCANA} component={Simple} />
  </Tab.Navigator>
);
const ref = createNavigationContainerRef();
const App = () => (
  <NavigationContainer ref={ref}>
    <Stack.Navigator>
      <Stack.Screen name={ROUTES.MAIN} component={Tabs} />
      {[ROUTES.BUAT_ITINERARY, ROUTES.MENYUSUN, ROUTES.DETAIL_ITINERARY, ROUTES.PILIH_AGEN, ROUTES.PESAN_AGEN].map((n) => (
        <Stack.Screen key={n} name={n} component={Simple} />
      ))}
    </Stack.Navigator>
  </NavigationContainer>
);
const stackNames = () => ref.getRootState().routes.map((r) => r.name);
const tabOf = () => {
  const main = ref.getRootState().routes[0];
  return main.state ? main.state.routes[main.state.index].name : null;
};

test('Menyusun selesai: tumpukan jadi [Rencana Saya, Detail Rencana]', async () => {
  render(<App />);
  act(() => ref.navigate(ROUTES.BUAT_ITINERARY));
  act(() => ref.navigate(ROUTES.MENYUSUN));
  await act(async () => fireEvent.press(screen.getByTestId(`fresh-${ROUTES.MENYUSUN}`)));
  expect(stackNames()).toEqual([ROUTES.MAIN, ROUTES.DETAIL_ITINERARY]);
  act(() => ref.goBack());
  expect(stackNames()).toEqual([ROUTES.MAIN]);
  expect(tabOf()).toBe(ROUTES.RENCANA);
});

test('Pesanan terkirim: Pilih Agen & Formulir Pesanan dibuang, kembali ke Detail Rencana yang sama', async () => {
  render(<App />);
  act(() => ref.navigate(ROUTES.MAIN, { screen: ROUTES.RENCANA }));
  act(() => ref.navigate(ROUTES.DETAIL_ITINERARY, { id: 'it1' }));
  act(() => ref.navigate(ROUTES.PILIH_AGEN));
  act(() => ref.navigate(ROUTES.PESAN_AGEN));
  await act(async () => fireEvent.press(screen.getByTestId(`back-${ROUTES.PESAN_AGEN}`)));
  expect(stackNames()).toEqual([ROUTES.MAIN, ROUTES.DETAIL_ITINERARY]);
});

test('Pesan dari Buat Itinerary (rencana belum terbuka): tumpukan baru ke Rencana Saya', async () => {
  render(<App />);
  act(() => ref.navigate(ROUTES.BUAT_ITINERARY));
  act(() => ref.navigate(ROUTES.PILIH_AGEN));
  act(() => ref.navigate(ROUTES.PESAN_AGEN));
  await act(async () => fireEvent.press(screen.getByTestId(`back-${ROUTES.PESAN_AGEN}`)));
  expect(stackNames()).toEqual([ROUTES.MAIN, ROUTES.DETAIL_ITINERARY]);
  act(() => ref.goBack());
  expect(tabOf()).toBe(ROUTES.RENCANA);
});