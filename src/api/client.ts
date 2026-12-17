import type {
  AppLockAutoLockMinutes,
  AppLockStatus,
  AppLockType,
  AppSettings,
  BatchSpellcheckResult,
  BootstrapPayload,
  Category,
  CategoryPatch,
  CloudBackupFileEntry,
  DictationLaunchResult,
  DictationStatus,
  OneDriveStatus,
  ParsedTaskResult,
  Priority,
  SpellcheckTextResult,
  Subtask,
  SubtaskPatch,
  SystemInfoPayload,
  Todo,
  TodoPatch,
  UpdateCheckResult,
} from '../types';
import { extractRustErrorShape, isTauriRuntime, tauriInvoke } from './tauriBridge';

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

const USER_SAFE_ERROR_CODES = new Set(['VALIDATION_ERROR', 'NOT_FOUND', 'FORBIDDEN']);

async function invokeTauri<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await tauriInvoke<T>(cmd, args);
  } catch (err) {
    const shape = extractRustErrorShape(err);
    if (shape?.code === 'APP_LOCKED' && shape.lock) {
      throw new AppLockRequiredError(shape.lock, shape.message ?? 'APP_LOCKED');
    }
    if (shape?.code && USER_SAFE_ERROR_CODES.has(shape.code) && shape.message?.trim()) {
      throw new ApiLocalizedError(shape.message.trim());
    }
    if (shape?.code) {
      throw new Error(shape.code);
    }
    if (err instanceof Error) {
      throw err;
    }
    throw new Error(String(err));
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
    if (typeof window === 'undefined') return;
    if (!isTauriRuntime() && typeof fetch !== 'function') return;
    if (
      prefetchedBootstrapPromise &&
      Date.now() - prefetchedBootstrapAt < BOOTSTRAP_PREFETCH_TTL_MS
    ) {
      return;
    }
    const pending = isTauriRuntime()
      ? invokeTauri<BootstrapPayload>('cmd_bootstrap')
      : request<BootstrapPayload>('/api/bootstrap');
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
    if (isTauriRuntime()) {
      return invokeTauri<BootstrapPayload>('cmd_bootstrap');
    }
    return request<BootstrapPayload>('/api/bootstrap');
  },

  getSettings(): Promise<AppSettings> {
    if (isTauriRuntime()) {
      return invokeTauri<AppSettings>('cmd_get_settings');
    }
    return request<AppSettings>('/api/settings');
  },

  createCategory(input: {
    id?: string;
    name: string;
    color: string;
    pinned?: boolean;
  }): Promise<Category> {
    if (isTauriRuntime()) {
      return invokeTauri<Category>('cmd_create_category', { input });
    }
    return request<Category>('/api/categories', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateCategory(id: string, patch: CategoryPatch): Promise<Category> {
    if (isTauriRuntime()) {
      return invokeTauri<Category>('cmd_update_category', { id, patch });
    }
    return request<Category>(`/api/categories/${enc(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  deleteCategory(id: string): Promise<Category> {
    if (isTauriRuntime()) {
      return invokeTauri<Category>('cmd_delete_category', { id });
    }
    return request<Category>(`/api/categories/${enc(id)}`, {
      method: 'DELETE',
    });
  },

  restoreCategory(id: string): Promise<Category> {
    if (isTauriRuntime()) {
      return invokeTauri<Category>('cmd_restore_category', { id });
    }
    return request<Category>(`/api/categories/${enc(id)}/restore`, {
      method: 'POST',
    });
  },

  permanentDeleteCategory(id: string): Promise<{ ok: boolean }> {
    if (isTauriRuntime()) {
      return invokeTauri<{ ok: boolean }>('cmd_permanent_delete_category', { id });
    }
    return request<{ ok: boolean }>(`/api/categories/${enc(id)}/permanent`, {
      method: 'DELETE',
    });
  },

  reorderCategories(orderedIds: string[]): Promise<{ ok: boolean }> {
    if (isTauriRuntime()) {
      return invokeTauri<{ ok: boolean }>('cmd_reorder_categories', { orderedIds });
    }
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
    if (isTauriRuntime()) {
      return invokeTauri<Todo>('cmd_create_todo', { input });
    }
    return request<Todo>('/api/todos', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateTodo(id: string, patch: TodoPatch, options?: { keepalive?: boolean }): Promise<Todo> {
    if (isTauriRuntime()) {
      return invokeTauri<Todo>('cmd_update_todo', { id, patch });
    }
    return request<Todo>(`/api/todos/${enc(id)}`, {
      method: 'PATCH',
      ...(options?.keepalive ? { keepalive: true } : {}),
      body: JSON.stringify(patch),
    });
  },

  deleteTodo(id: string): Promise<Todo> {
    if (isTauriRuntime()) {
      return invokeTauri<Todo>('cmd_delete_todo', { id });
    }
    return request<Todo>(`/api/todos/${enc(id)}`, {
      method: 'DELETE',
    });
  },

  restoreTodo(id: string): Promise<Todo> {
    if (isTauriRuntime()) {
      return invokeTauri<Todo>('cmd_restore_todo', { id });
    }
    return request<Todo>(`/api/todos/${enc(id)}/restore`, {
      method: 'POST',
    });
  },

  permanentDeleteTodo(id: string): Promise<{ ok: boolean }> {
    if (isTauriRuntime()) {
      return invokeTauri<{ ok: boolean }>('cmd_permanent_delete_todo', { id });
    }
    return request<{ ok: boolean }>(`/api/todos/${enc(id)}/permanent`, {
      method: 'DELETE',
    });
  },

  clearCompleted(categoryId?: string | null): Promise<{ ok: boolean; trashedTodos: Todo[] }> {
    if (isTauriRuntime()) {
      return invokeTauri<{ ok: boolean; trashedTodos: Todo[] }>('cmd_clear_completed', {
        categoryId: categoryId ?? null,
      });
    }
    const query = categoryId ? `?categoryId=${enc(categoryId)}` : '';
    return request<{ ok: boolean; trashedTodos: Todo[] }>(`/api/todos/completed${query}`, {
      method: 'DELETE',
    });
  },

  emptyTrash(): Promise<{ ok: boolean; deletedTodos: number; deletedCategories: number }> {
    if (isTauriRuntime()) {
      return invokeTauri<{ ok: boolean; deletedTodos: number; deletedCategories: number }>(
        'cmd_empty_trash',
      );
    }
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
    if (isTauriRuntime()) {
      return invokeTauri('cmd_restore_all_trash', { scope });
    }
    return request('/api/trash/restore-all', {
      method: 'POST',
      body: JSON.stringify(scope === 'all' ? {} : { scope }),
    });
  },

  reorderTodos(orderedIds: string[]): Promise<{ ok: boolean }> {
    if (isTauriRuntime()) {
      return invokeTauri<{ ok: boolean }>('cmd_reorder_todos', { orderedIds });
    }
    return request<{ ok: boolean }>('/api/todos/reorder', {
      method: 'PATCH',
      body: JSON.stringify({ orderedIds }),
    });
  },

  createSubtask(todoId: string, title: string): Promise<Subtask> {
    if (isTauriRuntime()) {
      return invokeTauri<Subtask>('cmd_create_subtask', { todoId, title });
    }
    return request<Subtask>(`/api/todos/${enc(todoId)}/subtasks`, {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
  },

  updateSubtask(id: string, patch: SubtaskPatch): Promise<Subtask> {
    if (isTauriRuntime()) {
      return invokeTauri<Subtask>('cmd_update_subtask', { id, patch });
    }
    return request<Subtask>(`/api/subtasks/${enc(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  deleteSubtask(id: string): Promise<{ ok: boolean }> {
    if (isTauriRuntime()) {
      return invokeTauri<{ ok: boolean }>('cmd_delete_subtask', { id });
    }
    return request<{ ok: boolean }>(`/api/subtasks/${enc(id)}`, {
      method: 'DELETE',
    });
  },

  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    if (isTauriRuntime()) {
      return invokeTauri<AppSettings>('cmd_update_settings', { patch });
    }
    return request<AppSettings>('/api/settings', {
      method: 'PATCH',
      keepalive: true,
      body: JSON.stringify(patch),
    });
  },

  importBackup(payload: unknown): Promise<BootstrapPayload> {
    if (isTauriRuntime()) {
      return invokeTauri<BootstrapPayload>('cmd_import_backup', { payload });
    }
    return request<BootstrapPayload>('/api/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async checkForUpdates(): Promise<UpdateCheckResult> {
    if (typeof window !== 'undefined' && window.agendameaWindow?.checkForUpdates) {
      return window.agendameaWindow.checkForUpdates();
    }
    if (isTauriRuntime()) {
      return invokeTauri<UpdateCheckResult>('cmd_updater_check');
    }
    return request<UpdateCheckResult>('/api/update-check');
  },

  getOneDriveStatus(): Promise<OneDriveStatus> {
    if (isTauriRuntime()) {
      return invokeTauri<OneDriveStatus>('cmd_cloud_status');
    }
    return request<OneDriveStatus>('/api/onedrive/status');
  },

  connectOneDrive(input?: {
    folderPath?: string;
    accountEmail?: string;
    autoSync?: boolean;
  }): Promise<OneDriveStatus> {
    if (isTauriRuntime()) {
      return invokeTauri<OneDriveStatus>('cmd_cloud_connect', {
        folderPath: input?.folderPath ?? null,
        autoSync: typeof input?.autoSync === 'boolean' ? input.autoSync : null,
      });
    }
    return request<OneDriveStatus>('/api/onedrive/connect', {
      method: 'POST',
      body: JSON.stringify(input ?? {}),
    });
  },

  disconnectOneDrive(): Promise<OneDriveStatus> {
    if (isTauriRuntime()) {
      return invokeTauri<OneDriveStatus>('cmd_cloud_disconnect');
    }
    return request<OneDriveStatus>('/api/onedrive/disconnect', {
      method: 'POST',
    });
  },

  syncOneDrivePush(): Promise<OneDriveStatus> {
    if (isTauriRuntime()) {
      return invokeTauri<OneDriveStatus>('cmd_cloud_sync_push');
    }
    return request<OneDriveStatus>('/api/onedrive/sync-push', {
      method: 'POST',
    });
  },

  syncOneDrivePull(): Promise<{ status: OneDriveStatus; bootstrap: BootstrapPayload }> {
    if (isTauriRuntime()) {
      return invokeTauri<{ status: OneDriveStatus; bootstrap: BootstrapPayload }>(
        'cmd_cloud_sync_pull',
      );
    }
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
    if (isTauriRuntime()) {
      return invokeTauri<{ ok: boolean; path?: string }>('cmd_cloud_open_folder', {
        folderPath: folderPath ?? null,
      });
    }
    return request<{ ok: boolean; path?: string }>('/api/onedrive/open-folder', {
      method: 'POST',
      body: JSON.stringify({ folderPath: folderPath ?? undefined }),
    });
  },

  resetAllData(options?: { resetSettings?: boolean }): Promise<BootstrapPayload> {
    if (isTauriRuntime()) {
      return invokeTauri<BootstrapPayload>('cmd_reset_all_data', {
        resetSettings: Boolean(options?.resetSettings),
      });
    }
    return request<BootstrapPayload>('/api/reset', {
      method: 'POST',
      body: JSON.stringify(options ?? {}),
    });
  },

  resetSettingsOnly(): Promise<BootstrapPayload> {
    if (isTauriRuntime()) {
      return invokeTauri<BootstrapPayload>('cmd_reset_settings_only');
    }
    return request<BootstrapPayload>('/api/settings/reset', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  getSystemInfo(): Promise<SystemInfoPayload> {
    if (isTauriRuntime()) {
      return invokeTauri<SystemInfoPayload>('cmd_get_system_info');
    }
    return request('/api/system/info');
  },

  reportCrash(report: {
    source: string;
    name: string;
    message: string;
    stack?: string;
    componentStack?: string;
  }): Promise<{ ok: boolean }> {
    if (isTauriRuntime()) {
      return invokeTauri<{ ok: boolean }>('cmd_write_crash_report', { report });
    }
    return request<{ ok: boolean }>('/api/diagnostics/crash', {
      method: 'POST',
      body: JSON.stringify(report),
    });
  },

  listCloudBackups(): Promise<{ backups: CloudBackupFileEntry[] }> {
    if (isTauriRuntime()) {
      return invokeTauri<{ backups: CloudBackupFileEntry[] }>('cmd_cloud_list_backups');
    }
    return request('/api/onedrive/backups');
  },

  restoreCloudBackupFile(fileName: string): Promise<{
    status: OneDriveStatus;
    bootstrap: BootstrapPayload;
  }> {
    if (isTauriRuntime()) {
      return invokeTauri('cmd_cloud_restore_file', { fileName });
    }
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
    if (isTauriRuntime()) {
      const res = await invokeTauri<{ jsonText: string; fileName: string }>('cmd_export_backup');
      return {
        blob: new Blob([res.jsonText], { type: 'application/json;charset=utf-8' }),
        fileName: res.fileName || 'vellium-tasks-backup.json',
      };
    }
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
      const fileName = match?.[1] ?? 'vellium-tasks-backup.json';
      const blob = await res.blob();
      return { blob, fileName };
    } finally {
      window.clearTimeout(timer);
    }
  },

  getAppLockStatus(): Promise<AppLockStatus> {
    if (isTauriRuntime()) {
      return invokeTauri<AppLockStatus>('cmd_app_lock_status');
    }
    return request<AppLockStatus>('/api/security/lock/status');
  },

  lockAppNow(): Promise<AppLockStatus> {
    if (isTauriRuntime()) {
      return invokeTauri<AppLockStatus>('cmd_app_lock_now');
    }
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
    if (isTauriRuntime()) {
      return invokeTauri('cmd_app_lock_verify', { secret });
    }
    return postAppLockJson('/api/security/lock/verify', { secret });
  },

  recoverAppLock(recoveryCode: string): Promise<{
    ok: boolean;
    status: AppLockStatus;
    code?: string;
    retryAfterSeconds?: number;
  }> {
    if (isTauriRuntime()) {
      return invokeTauri('cmd_app_lock_recover', { recoveryCode });
    }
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
    if (isTauriRuntime()) {
      return invokeTauri('cmd_app_lock_setup', {
        lockType: input.type,
        secret: input.secret,
        autoLockMinutes: input.autoLockMinutes ?? null,
        lockOnMinimize: typeof input.lockOnMinimize === 'boolean' ? input.lockOnMinimize : null,
      });
    }
    return postAppLockJson('/api/security/lock/setup', input);
  },

  changeAppLock(input: { currentSecret: string; type: AppLockType; newSecret: string }): Promise<{
    ok: boolean;
    recoveryCode?: string;
    status: AppLockStatus;
    code?: string;
    retryAfterSeconds?: number;
  }> {
    if (isTauriRuntime()) {
      return invokeTauri('cmd_app_lock_change', {
        currentSecret: input.currentSecret,
        lockType: input.type,
        newSecret: input.newSecret,
      });
    }
    return postAppLockJson('/api/security/lock/change', input);
  },

  disableAppLock(currentSecret: string): Promise<{
    ok: boolean;
    status: AppLockStatus;
    code?: string;
    retryAfterSeconds?: number;
  }> {
    if (isTauriRuntime()) {
      return invokeTauri('cmd_app_lock_disable', { currentSecret });
    }
    return postAppLockJson('/api/security/lock/disable', { currentSecret });
  },

  updateAppLockConfig(input: {
    autoLockMinutes?: AppLockAutoLockMinutes;
    lockOnMinimize?: boolean;
  }): Promise<AppLockStatus> {
    if (isTauriRuntime()) {
      return invokeTauri<AppLockStatus>('cmd_app_lock_update_config', {
        autoLockMinutes: input.autoLockMinutes ?? null,
        lockOnMinimize: typeof input.lockOnMinimize === 'boolean' ? input.lockOnMinimize : null,
      });
    }
    return request<AppLockStatus>('/api/security/lock/config', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  async parseTaskNlp(input: string, todayIso?: string): Promise<ParsedTaskResult | null> {
    if (!isTauriRuntime()) {
      return null;
    }
    return invokeTauri<ParsedTaskResult>('cmd_nlp_parse_task', {
      input,
      todayIso: todayIso ?? null,
    });
  },

  async spellcheckText(text: string, language: string): Promise<SpellcheckTextResult> {
    if (!isTauriRuntime()) {
      return {
        available: false,
        localeUsed: '',
        requestedLocale: language,
        issues: [],
        latencyUs: 0,
      };
    }
    return invokeTauri<SpellcheckTextResult>('cmd_nlp_spellcheck_text', {
      text,
      language,
    });
  },

  async spellcheckBatch(language: string, maxTodos = 250): Promise<BatchSpellcheckResult> {
    if (!isTauriRuntime()) {
      return {
        available: false,
        localeUsed: '',
        requestedLocale: language,
        scannedTodos: 0,
        items: [],
        latencyUs: 0,
      };
    }
    return invokeTauri<BatchSpellcheckResult>('cmd_nlp_spellcheck_batch', {
      language,
      maxTodos,
    });
  },

  async getDictationStatus(language: string): Promise<DictationStatus> {
    if (!isTauriRuntime()) {
      return {
        supportedForLocale: false,
        isWindows: false,
        onlineSpeechEnabled: null,
        privacySettingsUri: 'ms-settings:privacy-speech',
        languageSettingsUri: 'ms-settings:regionlanguage',
        shortcutHint: 'Win + H',
      };
    }
    return invokeTauri<DictationStatus>('cmd_dictation_status', { language });
  },

  async launchDictation(language: string): Promise<DictationLaunchResult> {
    if (!isTauriRuntime()) {
      return {
        launched: false,
        method: 'unsupported',
        onlineSpeechEnabled: null,
      };
    }
    return invokeTauri<DictationLaunchResult>('cmd_dictation_launch', { language });
  },
};
