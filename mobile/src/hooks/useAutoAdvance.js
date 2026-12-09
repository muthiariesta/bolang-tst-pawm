import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

// Timer untuk carousel yang bergeser sendiri (default tiap 5 detik).
// - Berhenti selama pengguna menggeser (pause), lalu hitungan mulai dari nol lagi (resume).
// - Mati bila pengguna menyalakan "Kurangi gerakan" (reduce motion) di HP.
//   const { pause, resume } = useAutoAdvance(() => next(), { enabled: events.length > 1 });
export default function useAutoAdvance(onTick, { enabled = true, interval = 3000 } = {}) {
  const tick = useRef(onTick);
  tick.current = onTick;
  const [paused, setPaused] = useState(false);
  const [cycle, setCycle] = useState(0); // naik setiap resume → timer diulang dari awal
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((on) => alive && setReduceMotion(Boolean(on)))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (on) => setReduceMotion(Boolean(on)));
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);

  useEffect(() => {
    if (!enabled || paused || reduceMotion) return undefined;
    const id = setInterval(() => tick.current(), interval);
    return () => clearInterval(id);
  }, [enabled, paused, reduceMotion, interval, cycle]);

  const pause = useCallback(() => setPaused(true), []);
  const resume = useCallback(() => {
    setPaused(false);
    setCycle((c) => c + 1);
  }, []);
  return { pause, resume };
}
