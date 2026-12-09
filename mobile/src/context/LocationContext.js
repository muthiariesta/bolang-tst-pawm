import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import * as Location from 'expo-location';
import { getItem, setItem } from '../services/storage';
import { START_POINTS } from '../data/constants';
import { haversineKm } from '../utils/geo';

// Posisi pengguna secara real-time (expo-location, izin "saat aplikasi dipakai").
// Jarak di kartu tempat, kuliner, dan Detail Tempat diukur dari posisi ini.
// Bila izin ditolak atau GPS mati, acuannya kembali ke Alun-Alun Bandung.
// Izin & GPS dicek ulang setiap aplikasi aktif lagi, jadi perubahan dari Pengaturan HP langsung terbaca.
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
  const [canAskAgain, setCanAskAgain] = useState(true); // false = ditolak permanen, dialog sistem tidak muncul lagi
  const watcher = useRef(null);

  const stopWatching = useCallback(() => {
    watcher.current?.remove?.();
    watcher.current = null;
  }, []);

  const startWatching = useCallback(async () => {
    if (watcher.current) return true;
    try {
      const last = await Location.getLastKnownPositionAsync?.();
      if (last?.coords) setCoords({ lat: last.coords.latitude, lon: last.coords.longitude, accuracy: last.coords.accuracy });
      watcher.current = await Location.watchPositionAsync(WATCH, (pos) => {
        setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy });
      });
      setStatus('granted'); // pulih dari 'unavailable' bila GPS sudah dinyalakan lagi
      return true;
    } catch (e) {
      setStatus('unavailable'); // GPS mati atau layanan lokasi tidak ada
      return false;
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
        setCanAskAgain(perm.canAskAgain !== false);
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

  // Saat aplikasi aktif lagi: cek ulang izin (mungkin baru diubah di Pengaturan HP) dan nyalakan lagi pelacakan.
  // Saat ke latar belakang: berhenti melacak supaya hemat baterai.
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (state) => {
      if (state !== 'active') {
        stopWatching();
        return;
      }
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        setCanAskAgain(perm.canAskAgain !== false);
        if (perm.status === 'granted') {
          setStatus('granted');
          startWatching();
        } else {
          // izin dicabut: lupakan posisi lama, jarak kembali dari Alun-Alun
          stopWatching();
          setCoords(null);
          setStatus(perm.status);
        }
      } catch (e) {
        setStatus('unavailable');
      }
    });
    return () => sub.remove();
  }, [startWatching, stopWatching]);

  // Dipanggil dari modal izin (tombol "Izinkan akses lokasi")
  const request = useCallback(async () => {
    await setItem(ASKED_KEY, '1');
    setAsked(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      setStatus(perm.status);
      setCanAskAgain(perm.canAskAgain !== false);
      // izin ada tapi GPS mati → 'unavailable'
      if (perm.status === 'granted' && !(await startWatching())) return 'unavailable';
      return perm.status;
    } catch (e) {
      setStatus('unavailable');
      return 'unavailable';
    }
  }, [startWatching]);

  // Ditolak permanen: arahkan ke halaman izin aplikasi di Pengaturan HP
  const openSettings = useCallback(() => Linking.openSettings().catch(() => {}), []);

  // "Nanti saja": jangan tanya lagi otomatis
  const dismiss = useCallback(async () => {
    await setItem(ASKED_KEY, '1');
    setAsked(true);
  }, []);

  // Minta izin dari bagian yang memang butuh lokasi (peta "Posisi saya", jarak, carousel terdekat).
  // Membuka pop-up izin yang sama dengan reason sesuai konteks; hasilnya status akhir ('granted' bila berhasil).
  //   const status = await location.ask('peta');
  const [prompt, setPrompt] = useState(null); // { reason } | null
  const resolver = useRef(null);
  const finishPrompt = useCallback((result) => {
    setPrompt(null);
    resolver.current?.(result);
    resolver.current = null;
  }, []);
  const ask = useCallback(
    (reason = 'jarak') => {
      if (status === 'granted') return Promise.resolve('granted');
      resolver.current?.(status); // pop-up sebelumnya (bila ada) dianggap selesai
      return new Promise((resolve) => {
        resolver.current = resolve;
        setPrompt({ reason });
      });
    },
    [status],
  );
  // Kembali dari Pengaturan HP dengan izin aktif → pop-up tertutup sendiri
  useEffect(() => {
    if (prompt && status === 'granted') finishPrompt('granted');
  }, [prompt, status, finishPrompt]);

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
      canAskAgain,
      request,
      dismiss,
      openSettings,
      prompt,
      ask,
      finishPrompt,
      distanceTo: (p) => (p && p.lat != null && p.lon != null ? haversineKm(origin, { lat: Number(p.lat), lon: Number(p.lon) }) * 1000 : null),
    };
  }, [status, coords, asked, canAskAgain, request, dismiss, openSettings, prompt, ask, finishPrompt]);

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

export function useLocation() {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error('useLocation harus dipakai di dalam LocationProvider');
  return ctx;
}
