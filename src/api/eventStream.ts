/**
 * Shared singleton live event subscription bus.
 * - Inside Tauri v2 desktop runtime: listens directly to Rust `agendamea://data-changed` events.
 * - In browser/test environments: maintains at most ONE active EventSource (/api/events).
 */

import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { isTauriRuntime } from './tauriBridge';

export interface ServerEventPayload {
  type?: string;
  reason?: string;
  modelId?: string;
  receivedBytes?: number;
  totalBytes?: number;
  percent?: number;
  resumed?: boolean;
  done?: boolean;
  [key: string]: unknown;
}

type EventListener = (payload: ServerEventPayload | null) => void;

const listeners = new Set<EventListener>();
let sharedSource: EventSource | null = null;
let tauriUnlisten: UnlistenFn | null = null;
let tauriListening = false;
let tauriConnGen = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempt = 0;

function dispatchToListeners(parsed: ServerEventPayload | null): void {
  for (const listener of listeners) {
    try {
      listener(parsed);
    } catch {
      // Isolate individual subscriber errors
    }
  }
}

function clearReconnectTimer(): void {
  if (reconnectTimer !== null) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function scheduleReconnect(): void {
  if (reconnectTimer !== null || listeners.size === 0) return;
  const delayMs = Math.min(15_000, 1000 * 2 ** reconnectAttempt);
  reconnectAttempt = Math.min(reconnectAttempt + 1, 5);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    ensureConnection();
  }, delayMs);
}

function ensureConnection(): void {
  if (listeners.size === 0) return;

  if (isTauriRuntime()) {
    if (tauriListening) return;
    tauriListening = true;
    const gen = ++tauriConnGen;
    void listen<ServerEventPayload>('agendamea://data-changed', (evt) => {
      if (gen !== tauriConnGen) return;
      dispatchToListeners(evt.payload ?? null);
    })
      .then((unlisten) => {
        if (listeners.size === 0 || gen !== tauriConnGen) {
          unlisten();
          if (gen === tauriConnGen) {
            tauriListening = false;
          }
        } else {
          tauriUnlisten = unlisten;
        }
      })
      .catch(() => {
        if (gen === tauriConnGen) {
          tauriListening = false;
        }
      });
    return;
  }

  if (typeof EventSource === 'undefined') return;
  if (sharedSource && sharedSource.readyState !== EventSource.CLOSED) return;
  if (sharedSource) {
    try {
      sharedSource.close();
    } catch {
      // Ignore close error on closed source
    }
    sharedSource = null;
  }
  clearReconnectTimer();
  try {
    const source = new EventSource('/api/events');
    source.onopen = () => {
      reconnectAttempt = 0;
    };
    source.onmessage = (evt) => {
      let parsed: ServerEventPayload | null = null;
      try {
        parsed = JSON.parse(evt.data) as ServerEventPayload;
      } catch {
        parsed = null;
      }
      dispatchToListeners(parsed);
    };
    source.onerror = () => {
      if (source.readyState === EventSource.CLOSED) {
        try {
          source.close();
        } catch {
          // Ignore close errors
        }
        if (sharedSource === source) {
          sharedSource = null;
        }
        scheduleReconnect();
      }
    };
    sharedSource = source;
  } catch {
    sharedSource = null;
    scheduleReconnect();
  }
}

function releaseConnectionIfIdle(): void {
  if (listeners.size === 0) {
    clearReconnectTimer();
    reconnectAttempt = 0;
    tauriConnGen += 1;
    if (tauriUnlisten) {
      tauriUnlisten();
      tauriUnlisten = null;
    }
    tauriListening = false;
    if (sharedSource) {
      try {
        sharedSource.close();
      } catch {
        // Ignore close errors
      }
      sharedSource = null;
    }
  }
}

export function subscribeServerEvents(listener: EventListener): () => void {
  listeners.add(listener);
  ensureConnection();
  return () => {
    listeners.delete(listener);
    releaseConnectionIfIdle();
  };
}
