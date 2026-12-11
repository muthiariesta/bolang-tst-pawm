import { CommonActions } from '@react-navigation/native';
import { ROUTES } from './routes';

const mainOnRencana = () => ({ name: ROUTES.MAIN, state: { index: 0, routes: [{ name: ROUTES.RENCANA }] } });

export function itineraryRoutes(itinerary) {
  return [mainOnRencana(), { name: ROUTES.DETAIL_ITINERARY, params: { id: itinerary.id, itinerary } }];
}

export function openItineraryFresh(navigation, itinerary) {
  navigation.dispatch(CommonActions.reset({ index: 1, routes: itineraryRoutes(itinerary) }));
}

export function backToItinerary(navigation, itinerary) {
  navigation.dispatch((state) => {
    let at = -1;
    state.routes.forEach((r, i) => {
      if (r.name === ROUTES.DETAIL_ITINERARY && (r.params?.id ?? r.params?.itinerary?.id) === itinerary.id) at = i;
    });
    const before = at >= 0 ? state.routes.slice(0, at) : [];
    const keepsBuild = before.some((r) => r.name === ROUTES.BUAT_ITINERARY || r.name === ROUTES.MENYUSUN);
    if (at >= 0 && !keepsBuild) {
      const routes = state.routes.slice(0, at + 1);
      return CommonActions.reset({ ...state, routes, index: routes.length - 1 });
    }
    return CommonActions.reset({ index: 1, routes: itineraryRoutes(itinerary) });
  });
}