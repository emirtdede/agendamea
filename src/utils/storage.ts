/**
 * No-op guarded localStorage helper.
 * Skips redundant `localStorage.setItem` calls when the persisted string value is already
 * identical, preventing Chromium WebView2 LevelDB disk flushes on startup and hydration.
 */
export function safeSetLocalStorage(key: string, value: string): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    if (localStorage.getItem(key) === value) {
      return false;
    }
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function safeGetLocalStorage(key: string): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeRemoveLocalStorage(key: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (localStorage.getItem(key) !== null) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage restrictions
  }
}
