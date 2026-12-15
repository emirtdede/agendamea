import type {
  AppLockAutoLockMinutes,
  AppLockStatus,
  AppLockType,
  AppSettings,
  BootstrapPayload,
  Category,
  CategoryPatch,
  CloudBackupFileEntry,
  OneDriveStatus,
  Priority,
  Subtask,
  SubtaskPatch,
  SystemInfoPayload,
  Todo,
  TodoPatch,
  UpdateCheckResult,
} from '../types';

const DEFAULT_TIMEOUT_MS = 10_000;

export class ApiLocalizedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiLocalizedError';
  }
}

export class AppLockRequiredError extends Error {
  readonly lock: AppLockStatus;

  constructor(lock: AppLockStatus, message = 'APP_LOCKED') {
    super(message);
    this.name = 'AppLockRequiredError';
    this.lock = lock;
  }
}

function getActiveClientLang(): string {
  if (typeof document !== 'undefined' && document.documentElement?.lang) {
    return document.documentElement.lang.trim() || 'en';
  }
  return 'en';
}

async function request<T>(
  url: string,
  options?: RequestInit,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const signal =
    options?.signal && typeof AbortSignal.any === 'function'
      ? AbortSignal.any([options.signal, controller.signal])
      : (options?.signal ?? controller.signal);

  try {
    const hasBody = options?.body !== undefined;
    const res = await fetch(url, {
      ...options,
      signal,
      headers: {
        'X-Agendamea-Source': 'ui',
        'X-Agendamea-Lang': getActiveClientLang(),
        ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
        ...(options?.headers ?? {}),
      },
    });

    if (!res.ok) {
      let localizedMsg: string | null = null;
      let lockedPayload: AppLockStatus | null = null;
      try {
        const data = await res.json();
        if (res.status === 423 && data?.code === 'APP_LOCKED' && data?.lock) {
          lockedPayload = data.lock as AppLockStatus;
        }
        if (typeof data?.error === 'string' && data.error.trim()) {
          localizedMsg = data.error.trim();
        }
      } catch {
        // Ignore JSON parse error
      }
      if (lockedPayload) {
        throw new AppLockRequiredError(lockedPayload, localizedMsg ?? 'APP_LOCKED');
      }
      if (localizedMsg) {
        throw new ApiLocalizedError(localizedMsg);
      }
      throw new Error(`HTTP ${res.status}`);
    }

    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (timedOut) {
        throw new Error('NETWORK_TIMEOUT');
      }
      throw err;
    }
    if (err instanceof Error && err.message && !(err instanceof TypeError)) {
      throw err;
    }
    throw new Error('NETWORK_UNREACHABLE');
  } finally {
    window.clearTimeout(timer);
  }
}

const enc = (id: string) => encodeURIComponent(id);

let prefetchedBootstrapPromise: Promise<BootstrapPayload> | null = null;
let prefetchedBootstrapAt = 0;
const BOOTSTRAP_PREFETCH_TTL_MS = 5_000;

async function postAppLockJson<T extends { ok: boolean; code?: string }>(
  url: string,
  payload: Record<string, unknown>,
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Agendamea-Source': 'ui',
        'X-Agendamea-Lang': getActiveClientLang(),
      },
      body: JSON.stringify(payload),
    });
    const parsed = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (parsed && typeof parsed.ok === 'boolean') {
      return parsed as unknown as T;
    }
    return {
      ok: false,
      code: typeof parsed?.code === 'string' ? parsed.code : `HTTP_${res.status}`,
    } as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export const api = {
  prefetchBootstrap(): void {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return;
    if (
      prefetchedBootstrapPromise &&
      Date.now() - prefetchedBootstrapAt < BOOTSTRAP_PREFETCH_TTL_MS
    ) {
      return;
    }
    const pending = request<BootstrapPayload>('/api/bootstrap');
    prefetchedBootstrapPromise = pending;
    prefetchedBootstrapAt = Date.now();
    void pending.catch(() => {
      if (prefetchedBootstrapPromise === pending) {
        prefetchedBootstrapPromise = null;
      }
    });
  },

  bootstrap(): Promise<BootstrapPayload> {
    if (
      prefetchedBootstrapPromise &&
      Date.now() - prefetchedBootstrapAt < BOOTSTRAP_PREFETCH_TTL_MS
    ) {
      const pending = prefetchedBootstrapPromise;
      prefetchedBootstrapPromise = null;
      return pending;
    }
    prefetchedBootstrapPromise = null;
    return request<BootstrapPayload>('/api/bootstrap');
  },

  getSettings(): Promise<AppSettings> {
    return request<AppSettings>('/api/settings');
  },

  createCategory(input: {
    id?: string;
    name: string;
    color: string;
    pinned?: boolean;
  }): Promise<Category> {
    return request<Category>('/api/categories', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateCategory(id: string, patch: CategoryPatch): Promise<Category> {
    return request<Category>(`/api/categories/${enc(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  deleteCategory(id: string): Promise<Category> {
    return request<Category>(`/api/categories/${enc(id)}`, {
      method: 'DELETE',
    });
  },

  restoreCategory(id: string): Promise<Category> {
    return request<Category>(`/api/categories/${enc(id)}/restore`, {
      method: 'POST',
    });
  },

  permanentDeleteCategory(id: string): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/categories/${enc(id)}/permanent`, {
      method: 'DELETE',
    });
  },

  reorderCategories(orderedIds: string[]): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>('/api/categories/reorder', {
      method: 'PATCH',
      body: JSON.stringify({ orderedIds }),
    });
  },

  createTodo(input: {
    id?: string;
    title: string;
    notes?: string;
    completed?: boolean;
    important?: boolean;
    pinned?: boolean;
    priority?: Priority;
    startDate?: string | null;
    dueDate?: string | null;
    dueTime?: string | null;
    tags?: string[];
    categoryId?: string | null;
    subtasks?: Array<{ title: string; completed?: boolean }>;
  }): Promise<Todo> {
    return request<Todo>('/api/todos', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateTodo(id: string, patch: TodoPatch, options?: { keepalive?: boolean }): Promise<Todo> {
    return request<Todo>(`/api/todos/${enc(id)}`, {
      method: 'PATCH',
      ...(options?.keepalive ? { keepalive: true } : {}),
      body: JSON.stringify(patch),
    });
  },

  deleteTodo(id: string): Promise<Todo> {
    return request<Todo>(`/api/todos/${enc(id)}`, {
      method: 'DELETE',
    });
  },

  restoreTodo(id: string): Promise<Todo> {
    return request<Todo>(`/api/todos/${enc(id)}/restore`, {
      method: 'POST',
    });
  },

  permanentDeleteTodo(id: string): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/todos/${enc(id)}/permanent`, {
      method: 'DELETE',
    });
  },

  clearCompleted(categoryId?: string | null): Promise<{ ok: boolean; trashedTodos: Todo[] }> {
    const query = categoryId ? `?categoryId=${enc(categoryId)}` : '';
    return request<{ ok: boolean; trashedTodos: Todo[] }>(`/api/todos/completed${query}`, {
      method: 'DELETE',
    });
  },

  emptyTrash(): Promise<{ ok: boolean; deletedTodos: number; deletedCategories: number }> {
    return request<{ ok: boolean; deletedTodos: number; deletedCategories: number }>('/api/trash', {
      method: 'DELETE',
    });
  },

  restoreAllTrash(scope: 'all' | 'todos' | 'categories' = 'all'): Promise<{
    ok: boolean;
    restoredTodos: number;
    restoredCategories: number;
    bootstrap: BootstrapPayload;
  }> {
    return request('/api/trash/restore-all', {
      method: 'POST',
      body: JSON.stringify(scope === 'all' ? {} : { scope }),
    });
  },

  reorderTodos(orderedIds: string[]): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>('/api/todos/reorder', {
      method: 'PATCH',
      body: JSON.stringify({ orderedIds }),
    });
  },

  createSubtask(todoId: string, title: string): Promise<Subtask> {
    return request<Subtask>(`/api/todos/${enc(todoId)}/subtasks`, {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
  },

  updateSubtask(id: string, patch: SubtaskPatch): Promise<Subtask> {
    return request<Subtask>(`/api/subtasks/${enc(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  deleteSubtask(id: string): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/subtasks/${enc(id)}`, {
      method: 'DELETE',
    });
  },

  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    return request<AppSettings>('/api/settings', {
      method: 'PATCH',
      keepalive: true,
      body: JSON.stringify(patch),
    });
  },

  importBackup(payload: unknown): Promise<BootstrapPayload> {
    return request<BootstrapPayload>('/api/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async checkForUpdates(): Promise<UpdateCheckResult> {
    if (typeof window !== 'undefined' && window.agendameaWindow?.checkForUpdates) {
      return window.agendameaWindow.checkForUpdates();
    }
    return request<UpdateCheckResult>('/api/update-check');
  },

  getOneDriveStatus(): Promise<OneDriveStatus> {
    return request<OneDriveStatus>('/api/onedrive/status');
  },

  connectOneDrive(input?: {
    folderPath?: string;
    accountEmail?: string;
    autoSync?: boolean;
  }): Promise<OneDriveStatus> {
    return request<OneDriveStatus>('/api/onedrive/connect', {
      method: 'POST',
      body: JSON.stringify(input ?? {}),
    });
  },

  disconnectOneDrive(): Promise<OneDriveStatus> {
    return request<OneDriveStatus>('/api/onedrive/disconnect', {
      method: 'POST',
    });
  },

  syncOneDrivePush(): Promise<OneDriveStatus> {
    return request<OneDriveStatus>('/api/onedrive/sync-push', {
      method: 'POST',
    });
  },

  syncOneDrivePull(): Promise<{ status: OneDriveStatus; bootstrap: BootstrapPayload }> {
    return request<{ status: OneDriveStatus; bootstrap: BootstrapPayload }>(
      '/api/onedrive/sync-pull',
      {
        method: 'POST',
      },
    );
  },

  async openOneDriveFolder(folderPath?: string | null): Promise<{ ok: boolean; path?: string }> {
    if (typeof window !== 'undefined' && window.agendameaWindow?.openOneDriveFolder) {
      return window.agendameaWindow.openOneDriveFolder(folderPath);
    }
    return request<{ ok: boolean; path?: string }>('/api/onedrive/open-folder', {
      method: 'POST',
      body: JSON.stringify({ folderPath: folderPath ?? undefined }),
    });
  },

  resetAllData(options?: { resetSettings?: boolean }): Promise<BootstrapPayload> {
    return request<BootstrapPayload>('/api/reset', {
      method: 'POST',
      body: JSON.stringify(options ?? {}),
    });
  },

  resetSettingsOnly(): Promise<BootstrapPayload> {
    return request<BootstrapPayload>('/api/settings/reset', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  getSystemInfo(): Promise<SystemInfoPayload> {
    return request('/api/system/info');
  },

  listCloudBackups(): Promise<{ backups: CloudBackupFileEntry[] }> {
    return request('/api/onedrive/backups');
  },

  restoreCloudBackupFile(fileName: string): Promise<{
    status: OneDriveStatus;
    bootstrap: BootstrapPayload;
  }> {
    return request('/api/onedrive/restore-file', {
      method: 'POST',
      body: JSON.stringify({ fileName }),
    });
  },

  async exportBackupText(lang?: string): Promise<string> {
    const { blob } = await api.exportBackupBlob(lang);
    return blob.text();
  },

  async exportBackupBlob(lang?: string): Promise<{ blob: Blob; fileName: string }> {
    const qs = new URLSearchParams({ format: 'json' });
    const activeLang = lang || getActiveClientLang();
    qs.set('lang', activeLang);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
    try {
      const res = await fetch(`/api/export?${qs.toString()}`, {
        signal: controller.signal,
        headers: {
          'X-Agendamea-Source': 'ui',
          'X-Agendamea-Lang': activeLang,
        },
      });
      if (!res.ok) {
        let localizedMsg: string | null = null;
        try {
          const data = await res.json();
          if (typeof data?.error === 'string' && data.error.trim()) {
            localizedMsg = data.error.trim();
          }
        } catch {
          // Ignore non-JSON error body
        }
        if (localizedMsg) throw new ApiLocalizedError(localizedMsg);
        throw new Error(`HTTP ${res.status}`);
      }
      const disp = res.headers.get('content-disposition') ?? '';
      const match = disp.match(/filename="([^"]+)"/);
      const fileName = match?.[1] ?? 'agendamea-backup.json';
      const blob = await res.blob();
      return { blob, fileName };
    } finally {
      window.clearTimeout(timer);
    }
  },

  getAppLockStatus(): Promise<AppLockStatus> {
    return request<AppLockStatus>('/api/security/lock/status');
  },

  lockAppNow(): Promise<AppLockStatus> {
    return request<AppLockStatus>('/api/security/lock/lock', {
      method: 'POST',
    });
  },

  verifyAppLock(secret: string): Promise<{
    ok: boolean;
    status: AppLockStatus;
    code?: string;
    retryAfterSeconds?: number;
  }> {
    return postAppLockJson('/api/security/lock/verify', { secret });
  },

  recoverAppLock(recoveryCode: string): Promise<{
    ok: boolean;
    status: AppLockStatus;
    code?: string;
    retryAfterSeconds?: number;
  }> {
    return postAppLockJson('/api/security/lock/recover', { recoveryCode });
  },

  setupAppLock(input: {
    type: AppLockType;
    secret: string;
    autoLockMinutes?: AppLockAutoLockMinutes;
    lockOnMinimize?: boolean;
  }): Promise<{
    ok: boolean;
    recoveryCode?: string;
    status: AppLockStatus;
    code?: string;
  }> {
    return postAppLockJson('/api/security/lock/setup', input);
  },

  changeAppLock(input: { currentSecret: string; type: AppLockType; newSecret: string }): Promise<{
    ok: boolean;
    recoveryCode?: string;
    status: AppLockStatus;
    code?: string;
    retryAfterSeconds?: number;
  }> {
    return postAppLockJson('/api/security/lock/change', input);
  },

  disableAppLock(currentSecret: string): Promise<{
    ok: boolean;
    status: AppLockStatus;
    code?: string;
    retryAfterSeconds?: number;
  }> {
    return postAppLockJson('/api/security/lock/disable', { currentSecret });
  },

  updateAppLockConfig(input: {
    autoLockMinutes?: AppLockAutoLockMinutes;
    lockOnMinimize?: boolean;
  }): Promise<AppLockStatus> {
    return request<AppLockStatus>('/api/security/lock/config', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
};
