export type ShortcutScope =
  | 'global'
  | 'navigation'
  | 'tasks'
  | 'view'
  | 'accessibility'
  | 'notifications'
  | 'settings'
  | 'contextual';

export type ShortcutActionId =
  | 'commandPalette'
  | 'newTask'
  | 'search'
  | 'toggleSidebar'
  | 'navBack'
  | 'navForward'
  | 'openSettings'
  | 'openNotifications'
  | 'toggleThemeMode'
  | 'viewList'
  | 'viewKanban'
  | 'viewCalendar'
  | 'reorderUp'
  | 'reorderDown'
  | 'zoomIn'
  | 'zoomOut'
  | 'zoomReset'
  | 'toggleHighContrast';

export type ChordActionId =
  | 'chordAll'
  | 'chordToday'
  | 'chordImportant'
  | 'chordCompleted'
  | 'chordSettings'
  | 'chordShortcuts'
  | 'chordData'
  | 'chordTrash';

export type CustomShortcutsMap = Record<ShortcutActionId, string>;

export const DEFAULT_CUSTOM_SHORTCUTS: CustomShortcutsMap = {
  commandPalette: 'Ctrl+K',
  newTask: 'N',
  search: 'Ctrl+F',
  toggleSidebar: 'Ctrl+B',
  navBack: 'Alt+ArrowLeft',
  navForward: 'Alt+ArrowRight',
  openSettings: 'Ctrl+,',
  openNotifications: 'Alt+N',
  toggleThemeMode: 'Alt+T',
  viewList: 'Alt+1',
  viewKanban: 'Alt+2',
  viewCalendar: 'Alt+3',
  reorderUp: 'Alt+ArrowUp',
  reorderDown: 'Alt+ArrowDown',
  zoomIn: 'Ctrl+=',
  zoomOut: 'Ctrl+-',
  zoomReset: 'Ctrl+0',
  toggleHighContrast: 'Alt+H',
};

export interface ChordDefinition {
  id: ChordActionId;
  secondKey: string;
  displayKeys: string[];
  scope: ShortcutScope;
}

export const CHORD_SHORTCUTS: readonly ChordDefinition[] = [
  { id: 'chordAll', secondKey: 'A', displayKeys: ['G', 'A'], scope: 'navigation' },
  { id: 'chordToday', secondKey: 'T', displayKeys: ['G', 'T'], scope: 'navigation' },
  { id: 'chordImportant', secondKey: 'I', displayKeys: ['G', 'I'], scope: 'navigation' },
  { id: 'chordCompleted', secondKey: 'C', displayKeys: ['G', 'C'], scope: 'navigation' },
  { id: 'chordSettings', secondKey: 'S', displayKeys: ['G', 'S'], scope: 'settings' },
  { id: 'chordShortcuts', secondKey: 'K', displayKeys: ['G', 'K'], scope: 'settings' },
  { id: 'chordData', secondKey: 'B', displayKeys: ['G', 'B'], scope: 'settings' },
  { id: 'chordTrash', secondKey: 'R', displayKeys: ['G', 'R'], scope: 'settings' },
] as const;

export const DEFAULT_GLOBAL_QUICK_ADD_SHORTCUT = 'CommandOrControl+Alt+N';

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta', 'OS']);

function normalizeKeyToken(rawKey: string): string {
  const k = String(rawKey || '').trim();
  if (!k) return '';
  if (k === ' ') return 'Space';
  const lower = k.toLowerCase();
  if (lower === 'spacebar' || lower === 'space') return 'Space';
  if (lower === 'arrowup' || lower === 'up') return 'ArrowUp';
  if (lower === 'arrowdown' || lower === 'down') return 'ArrowDown';
  if (lower === 'arrowleft' || lower === 'left') return 'ArrowLeft';
  if (lower === 'arrowright' || lower === 'right') return 'ArrowRight';
  if (lower === 'escape' || lower === 'esc') return 'Escape';
  if (lower === 'enter' || lower === 'return') return 'Enter';
  if (lower === 'tab') return 'Tab';
  if (lower === 'backspace') return 'Backspace';
  if (lower === 'delete' || lower === 'del') return 'Delete';
  if (lower === 'plus' || k === '+') return '=';
  if (/^f([1-9]|1[0-2])$/i.test(k)) return k.toUpperCase();
  if (k.length === 1) return k.toUpperCase();
  return k;
}

export function normalizeShortcutString(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  // Preserve literal trailing '+' (e.g. '+' or 'Ctrl++' or 'Ctrl + +') before splitting on '+'
  let trailingPlus = false;
  let head = trimmed;
  if (head === '+') {
    trailingPlus = true;
    head = '';
  } else if (/\+\s*\+$/.test(head)) {
    trailingPlus = true;
    head = head.replace(/\+\s*\+$/, '');
  }
  const parts = head
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);
  if (trailingPlus) {
    parts.push('+');
  }
  if (parts.length === 0) return '';

  let ctrl = false;
  let alt = false;
  let shift = false;
  let meta = false;
  let mainKey = '';

  for (const part of parts) {
    const low = part.toLowerCase();
    if (low === 'ctrl' || low === 'control' || low === 'commandorcontrol' || low === 'cmdorctrl') {
      ctrl = true;
    } else if (low === 'alt' || low === 'option') {
      alt = true;
    } else if (low === 'shift') {
      shift = true;
    } else if (low === 'meta' || low === 'cmd' || low === 'command' || low === 'super') {
      meta = true;
    } else {
      mainKey = normalizeKeyToken(part);
    }
  }

  if (!mainKey) return '';
  const out: string[] = [];
  if (ctrl) out.push('Ctrl');
  if (alt) out.push('Alt');
  if (shift) out.push('Shift');
  if (meta) out.push('Meta');
  out.push(mainKey);
  return out.join('+');
}

export function toElectronAccelerator(raw: string): string {
  const norm = normalizeShortcutString(raw);
  if (!norm) return '';
  return norm
    .split('+')
    .map((token) => {
      if (token === 'Ctrl') return 'CommandOrControl';
      if (token === 'ArrowUp') return 'Up';
      if (token === 'ArrowDown') return 'Down';
      if (token === 'ArrowLeft') return 'Left';
      if (token === 'ArrowRight') return 'Right';
      return token;
    })
    .join('+');
}

export function formatShortcutDisplay(raw: string): string {
  const norm = normalizeShortcutString(raw);
  if (!norm) return '';
  return norm
    .split('+')
    .map((token) => {
      if (token === 'ArrowUp') return '↑';
      if (token === 'ArrowDown') return '↓';
      if (token === 'ArrowLeft') return '←';
      if (token === 'ArrowRight') return '→';
      if (token === '=') return '+';
      return token;
    })
    .join(' + ');
}

export function splitShortcutTokens(raw: string): string[] {
  const display = formatShortcutDisplay(raw);
  if (!display) return [];
  return display.split(' + ').filter(Boolean);
}

export function eventToShortcutString(
  e: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>,
  options?: { requireModifier?: boolean },
): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null;
  if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
    return null;
  }

  let keyName = normalizeKeyToken(e.key);
  if ((!keyName || keyName === 'Dead' || keyName === 'Process') && e.code) {
    if (e.code.startsWith('Key') && e.code.length === 4) {
      keyName = e.code.slice(3).toUpperCase();
    } else if (e.code.startsWith('Digit') && e.code.length === 6) {
      keyName = e.code.slice(5);
    } else if (e.code === 'Space') {
      keyName = 'Space';
    }
  }
  if (!keyName || keyName === 'Dead' || keyName === 'Unidentified') return null;

  const hasModifier = e.ctrlKey || e.metaKey || e.altKey || e.shiftKey;
  if (options?.requireModifier && !hasModifier && !/^F([1-9]|1[0-2])$/.test(keyName)) {
    return null;
  }

  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  parts.push(keyName);
  return parts.join('+');
}

export function matchesShortcutEvent(
  e: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>,
  shortcut: string,
): boolean {
  const norm = normalizeShortcutString(shortcut);
  if (!norm) return false;
  const parts = norm.split('+');
  const expectedKey = parts[parts.length - 1];
  const needCtrl = parts.includes('Ctrl');
  const needAlt = parts.includes('Alt');
  const needShift = parts.includes('Shift');
  const needMeta = parts.includes('Meta');

  const actualCtrl = e.ctrlKey || (e.metaKey && !needMeta);
  if (actualCtrl !== needCtrl) return false;
  if (e.altKey !== needAlt) return false;
  if (expectedKey !== '=' && e.shiftKey !== needShift) return false;
  if (needMeta && !e.metaKey) return false;

  const actualKey = normalizeKeyToken(e.key);
  if (actualKey === expectedKey) return true;
  if (
    expectedKey === '=' &&
    (e.key === '+' || e.key === '=' || e.code === 'Equal' || e.code === 'NumpadAdd')
  ) {
    return true;
  }
  if (expectedKey === '-' && (e.key === '-' || e.code === 'Minus' || e.code === 'NumpadSubtract')) {
    return true;
  }
  if (e.code === `Key${expectedKey}` || e.code === `Digit${expectedKey}`) return true;
  if (expectedKey === 'Space' && e.code === 'Space') return true;
  return false;
}

export function sanitizeCustomShortcuts(raw: unknown): CustomShortcutsMap {
  const result: CustomShortcutsMap = { ...DEFAULT_CUSTOM_SHORTCUTS };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(DEFAULT_CUSTOM_SHORTCUTS) as ShortcutActionId[]) {
    if (typeof obj[key] === 'string') {
      const trimmed = (obj[key] as string).trim();
      if (trimmed === '') {
        result[key] = '';
      } else {
        const norm = normalizeShortcutString(trimmed);
        if (norm) {
          result[key] = norm;
        }
      }
    }
  }
  return result;
}

export interface ShortcutConflictEntry {
  id: string;
  shortcut: string;
}

/**
 * Finds duplicate normalized shortcuts across both global OS hotkeys and in-app bindings.
 * Returns a Map from binding ID -> array of other colliding binding IDs.
 */
export function detectShortcutConflicts(
  entries: readonly ShortcutConflictEntry[],
): Map<string, string[]> {
  const byNorm = new Map<string, string[]>();
  for (const entry of entries) {
    const norm = normalizeShortcutString(entry.shortcut);
    if (!norm) continue;
    const list = byNorm.get(norm) ?? [];
    list.push(entry.id);
    byNorm.set(norm, list);
  }
  const conflicts = new Map<string, string[]>();
  for (const ids of byNorm.values()) {
    if (ids.length <= 1) continue;
    for (const id of ids) {
      conflicts.set(
        id,
        ids.filter((other) => other !== id),
      );
    }
  }
  return conflicts;
}
