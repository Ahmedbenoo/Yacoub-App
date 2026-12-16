import { useCallback, useRef } from 'react';
import { router, useFocusEffect, type Href } from 'expo-router';

const NAVIGATION_UNLOCK_MS = 2500;

/**
 * Expo Router `push` stacks a new screen on every tap.
 * On native the current screen stays interactive during the transition, so
 * repeated taps on the same control push duplicate pages and Back must be
 * pressed once per copy.
 */
export function usePushOnce() {
  const ready = useRef(true);
  const unlockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearUnlockTimer = useCallback(() => {
    if (!unlockTimer.current) return;
    clearTimeout(unlockTimer.current);
    unlockTimer.current = null;
  }, []);

  useFocusEffect(
    useCallback(() => {
      ready.current = true;
      return () => {
        ready.current = false;
        clearUnlockTimer();
      };
    }, [clearUnlockTimer]),
  );

  return useCallback(
    (href: Href) => {
      if (!ready.current) return;
      ready.current = false;
      router.push(href);
      clearUnlockTimer();
      unlockTimer.current = setTimeout(() => {
        ready.current = true;
        unlockTimer.current = null;
      }, NAVIGATION_UNLOCK_MS);
    },
    [clearUnlockTimer],
  );
}
