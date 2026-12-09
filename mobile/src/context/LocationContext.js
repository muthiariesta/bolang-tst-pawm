import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import { getItem, setItem } from '../services/storage';
import { START_POINTS } from '../data/constants';
import { haversineKm } from '../utils/geo';

// Posisi pengguna secara real-time (expo-location, izin "saat aplikasi dipakai").
// Jarak di kartu tempat, kuliner, dan Detail Tempat diukur dari posisi ini.
// Bila izin ditolak atau GPS mati, acuannya kembali ke Alun-Alun Bandung.
//   const { origin, isLive, distanceTo } = useLocation();
//   distanceTo(place) → meter dari posisi pengguna (atau Alun-Alun)
const LocationContext = createContext(null);
const ASKED_KEY = 'bolang.locationAsked';
const FALLBACK = START_POINTS[0];
const WATCH = { accuracy: Location.Accuracy?.Balanced ?? 3, distanceInterval: 50, timeInterval: 15000 };

export function LocationProvider({ children }) {
  // status: 'checking' | 'undetermined' | 'granted' | 'denied' | 'unavailable'
  const [status, setStatus] = useState('checking');
  const [asked, setAsked] = useState(true);
  const [coords, setCoords] = useState(null);
  const watcher = useRef(null);

  const stopWatching = useCallback(() => {
    watcher.current?.remove?.();
    watcher.current = null;
  }, []);

  const startWatching = useCallback(async () => {
    if (watcher.current) return;
    try {
      const last = await Location.getLastKnownPositionAsync?.();
      if (last?.coords) setCoords({ lat: last.coords.latitude, lon: last.coords.longitude, accuracy: last.coords.accuracy });
      watcher.current = await Location.watchPositionAsync(WATCH, (pos) => {
        setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy });
      });
    } catch (e) {
      setStatus('unavailable'); // GPS mati atau layanan lokasi tidak ada
    }
  }, []);

  // Cek izin saat aplikasi dibuka, tanpa memunculkan dialog sistem
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [perm, wasAsked] = await Promise.all([Location.getForegroundPermissionsAsync(), getItem(ASKED_KEY)]);
        if (!alive) return;
        setAsked(Boolean(wasAsked));
        setStatus(perm.status);
        if (perm.status === 'granted') startWatching();
      } catch (e) {
        if (alive) setStatus('unavailable');
      }
    })();
    return () => {
      alive = false;
      stopWatching();
    };
  }, [startWatching, stopWatching]);

  // Hemat baterai: berhenti melacak saat aplikasi di latar belakang
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && status === 'granted') startWatching();
      else if (state !== 'active') stopWatching();
    });
    return () => sub.remove();
  }, [status, startWatching, stopWatching]);

  // Dipanggil dari modal izin (tombol "Izinkan akses lokasi")
  const request = useCallback(async () => {
    await setItem(ASKED_KEY, '1');
    setAsked(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      setStatus(perm.status);
      if (perm.status === 'granted') await startWatching();
      return perm.status;
    } catch (e) {
      setStatus('unavailable');
      return 'unavailable';
    }
  }, [startWatching]);

  // "Nanti saja": jangan tanya lagi otomatis
  const dismiss = useCallback(async () => {
    await setItem(ASKED_KEY, '1');
    setAsked(true);
  }, []);

  const value = useMemo(() => {
    const isLive = status === 'granted' && !!coords;
    const origin = isLive ? coords : FALLBACK;
    return {
      status,
      coords,
      isLive,
      origin,
      originLabel: isLive ? 'posisimu' : FALLBACK.label,
      shouldAsk: !asked && status === 'undetermined',
      request,
      dismiss,
      distanceTo: (p) => (p && p.lat != null && p.lon != null ? haversineKm(origin, { lat: Number(p.lat), lon: Number(p.lon) }) * 1000 : null),
    };
  }, [status, coords, asked, request, dismiss]);

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

export function useLocation() {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error('useLocation harus dipakai di dalam LocationProvider');
  return ctx;
}
