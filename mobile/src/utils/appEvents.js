import { DeviceEventEmitter } from 'react-native';

export const ITINERARIES_CHANGED = 'bolang.itinerariesChanged';

export function notifyItinerariesChanged() {
  DeviceEventEmitter.emit(ITINERARIES_CHANGED);
}

export function onItinerariesChanged(handler) {
  const sub = DeviceEventEmitter.addListener(ITINERARIES_CHANGED, handler);
  return () => sub.remove();
}

export const ORDERS_CHANGED = 'bolang.ordersChanged';

export function notifyOrdersChanged() {
  DeviceEventEmitter.emit(ORDERS_CHANGED);
}

export function onOrdersChanged(handler) {
  const sub = DeviceEventEmitter.addListener(ORDERS_CHANGED, handler);
  return () => sub.remove();
}

export const APPLICATIONS_CHANGED = 'bolang.applicationsChanged';

export function notifyApplicationsChanged() {
  DeviceEventEmitter.emit(APPLICATIONS_CHANGED);
}

export function onApplicationsChanged(handler) {
  const sub = DeviceEventEmitter.addListener(APPLICATIONS_CHANGED, handler);
  return () => sub.remove();
}
