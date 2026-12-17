import { useEffect, useRef, useState } from 'react';

export function shouldSkipTransitionAnimation(options?: { skipInJsdom?: boolean }): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return true;
  if (
    options?.skipInJsdom !== false &&
    typeof navigator !== 'undefined' &&
    /jsdom/i.test(navigator.userAgent)
  ) {
    return true;
  }
  const cls = document.documentElement.classList;
  if (cls.contains('reduce-motion') || cls.contains('reduced-motion')) return true;
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return true;
  }
  return false;
}

/**
 * Keeps overlays, modals, popovers, dropdowns, and drawers mounted briefly while
 * their CSS exit animation runs so nothing ever snaps shut abruptly.
 *
 * Also retains the last truthy `value` while closing so content does not blank
 * out during the fade/scale-out transition.
 */
export function useAnimatedPresence<T>(
  value: T | null | undefined | false,
  durationMs = 170,
): {
  shouldRender: boolean;
  isClosing: boolean;
  retainedValue: T | null;
} {
  const isOpen = Boolean(value);
  const [mounted, setMounted] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const [retained, setRetained] = useState<T | null>(() => (isOpen ? (value as T) : null));
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (isOpen) {
      setRetained(value as T);
      setIsClosing(false);
      setMounted(true);
      return;
    }

    if (!mounted) {
      setIsClosing(false);
      setRetained(null);
      return;
    }

    if (shouldSkipTransitionAnimation() || durationMs <= 0) {
      setMounted(false);
      setIsClosing(false);
      setRetained(null);
      return;
    }

    setIsClosing(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setMounted(false);
      setIsClosing(false);
      setRetained(null);
    }, durationMs);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isOpen, value, mounted, durationMs]);

  return {
    shouldRender: isOpen || mounted,
    isClosing: !isOpen && isClosing,
    retainedValue: isOpen ? (value as T) : retained,
  };
}
