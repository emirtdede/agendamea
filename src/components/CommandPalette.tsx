import {
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Cloud,
  Columns3,
  Folder,
  Globe,
  Inbox,
  Keyboard,
  List,
  Loader2,
  Lock,
  Monitor,
  Moon,
  Palette,
  PanelLeft,
  Plus,
  Search,
  Settings,
  Shapes,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
  Trash2,
  ZoomIn,
} from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { aiClient } from '../api/aiClient';
import { localizeAiError } from '../i18n/core/aiCopy';
import { useI18n } from '../i18n/I18nContext';
import { preferencesStore, usePreferencesSelector } from '../store/preferencesStore';
import { useShortcutSelector } from '../store/shortcutStore';
import type {
  ActiveView,
  Category,
  LayoutMode,
  SettingsTabId,
  ThemeId,
  ThemeMode,
  Todo,
} from '../types';
import { formatShortcutDisplay, matchesShortcutEvent } from '../utils/shortcuts';
import { COLOR_THEME_PRESETS } from '../utils/themes';
import { getLocalDateString } from '../utils/todoLogic';

type CommandGroupKey = 'actions' | 'records' | 'navigation' | 'themes';

interface CommandItem {
  id: string;
  group: CommandGroupKey;
  title: string;
  subtitle?: string;
  keywords: string;
  searchHaystack?: string;
  badge?: string;
  icon: React.ReactNode;
  keepOpen?: boolean;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  todos: Todo[];
  categories: Category[];
  counts: {
    smart: Record<'all' | 'today' | 'important' | 'completed', number>;
    categories: Record<string, number>;
  };
  onNewTask: () => void;
  onSelectView: (view: ActiveView) => void;
  onSelectLayout: (mode: LayoutMode) => void;
  onSelectTodo: (todo: Todo) => void;
  onOpenSettings: (tab: SettingsTabId) => void;
  onOpenWelcomeWizard: () => void;
  appLockEnabled?: boolean;
  onLockAppNow?: () => void;
}

const CLOSE_ANIMATION_MS = 110;

function foldLocaleSearchText(raw: string): string {
  return raw
    .replace(/\u0130/g, 'i')
    .replace(/I/g, 'i')
    .replace(/\u0131/g, 'i')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u011f/g, 'g')
    .replace(/\u00fc/g, 'u')
    .replace(/\u015f/g, 's')
    .replace(/\u00f6/g, 'o')
    .replace(/\u00e7/g, 'c')
    .trim();
}

function matchesCommandQuery(haystackFolded: string, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  for (const tok of tokens) {
    if (!haystackFolded.includes(tok)) return false;
  }
  return true;
}

export function CommandPalette({
  open,
  onClose,
  todos,
  categories,
  counts,
  onNewTask,
  onSelectView,
  onSelectLayout,
  onSelectTodo,
  onOpenSettings,
  onOpenWelcomeWizard,
  appLockEnabled = false,
  onLockAppNow,
}: CommandPaletteProps) {
  const { t, lang, aiCopy, getThemeDisplayName } = useI18n();
  const prefs = usePreferencesSelector((s) => ({
    themeMode: s.themeMode,
    themeId: s.themeId,
    windowBackdrop: s.windowBackdrop,
    highContrast: s.highContrast,
    sidebarCollapsed: s.sidebarCollapsed,
    showMenuCounts: s.showMenuCounts,
  }));

  const [mounted, setMounted] = useState(open);
  const [isClosing, setIsClosing] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [semanticMatchIds, setSemanticMatchIds] = useState<string[]>([]);
  const [dailyBrief, setDailyBrief] = useState<{
    summary: string;
    focusOrder: string[];
    model: string;
    isError?: boolean;
    needsSetup?: boolean;
  } | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [semanticReady, setSemanticReady] = useState(false);
  const isMountedRef = useRef(true);
  const briefInFlightRef = useRef(false);
  const briefSeqRef = useRef(0);
  const lastBriefAtRef = useRef(0);
  const semanticSeqRef = useRef(0);
  const actionTimerRef = useRef<number | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      briefSeqRef.current += 1;
      if (actionTimerRef.current !== null) {
        window.clearTimeout(actionTimerRef.current);
        actionTimerRef.current = null;
      }
    };
  }, []);

  // Check semantic search availability ONCE per palette open (zero wasted IPC spam on every keystroke)
  useEffect(() => {
    if (!open || !aiClient.isSupported()) {
      setSemanticReady(false);
      return;
    }
    let active = true;
    void aiClient
      .getSnapshot(false)
      .then((snap) => {
        if (active) {
          setSemanticReady(Boolean(snap.capabilitiesReady.semantic_search));
        }
      })
      .catch(() => {
        if (active) setSemanticReady(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  const handleGenerateDailyBrief = useCallback(async () => {
    const now = Date.now();
    if (briefInFlightRef.current || now - lastBriefAtRef.current < 1500) return;
    lastBriefAtRef.current = now;
    if (!aiClient.isSupported()) {
      setDailyBrief({
        summary: aiCopy.aiNotInstalledPrompt,
        focusOrder: [],
        model: '',
        isError: true,
        needsSetup: true,
      });
      return;
    }
    const reqSeq = ++briefSeqRef.current;
    briefInFlightRef.current = true;
    setBriefLoading(true);
    setDailyBrief(null);
    try {
      const todayIso = getLocalDateString();
      const res = await aiClient.dailyBrief(lang, todayIso);
      if (!isMountedRef.current || briefSeqRef.current !== reqSeq) return;
      if (res.summary.trim()) {
        setDailyBrief({
          summary: res.summary.trim(),
          focusOrder: Array.from(new Set(res.focusOrder.map((f) => f.trim()).filter(Boolean))),
          model: res.modelUsed,
        });
      } else {
        setDailyBrief({
          summary: aiCopy.aiDailyBriefEmpty,
          focusOrder: [],
          model: '',
        });
      }
    } catch (err) {
      if (!isMountedRef.current || briefSeqRef.current !== reqSeq) return;
      const localized = localizeAiError(err, aiCopy);
      setDailyBrief({
        summary: localized.text,
        focusOrder: [],
        model: '',
        isError: true,
        needsSetup: localized.needsSetup,
      });
    } finally {
      if (briefSeqRef.current === reqSeq) {
        briefInFlightRef.current = false;
        if (isMountedRef.current) setBriefLoading(false);
      }
    }
  }, [lang, aiCopy]);

  // Debounced optional local semantic search (Qwen3-Embedding-0.6B / Ollama) merged with lexical search
  useEffect(() => {
    const clean = query.trim();
    if (!open || clean.length < 3 || !aiClient.isSupported() || !semanticReady) {
      setSemanticMatchIds([]);
      return;
    }
    let cancelled = false;
    const reqSeq = ++semanticSeqRef.current;
    const timer = window.setTimeout(() => {
      void aiClient
        .semanticSearch(clean, 6)
        .then((res) => {
          if (!cancelled && semanticSeqRef.current === reqSeq) {
            setSemanticMatchIds(res.matches.map((m) => m.todoId));
          }
        })
        .catch(() => {
          if (!cancelled && semanticSeqRef.current === reqSeq) setSemanticMatchIds([]);
        });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query, semanticReady]);

  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const closeTimerRef = useRef<number | null>(null);
  const isClosingRef = useRef(false);

  useEffect(() => {
    if (open) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      isClosingRef.current = false;
      setMounted(true);
      setIsClosing(false);
      setQuery('');
      setActiveIndex(0);
      setDailyBrief(null);
      const raf = window.requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(raf);
    }
    if (mounted && !isClosingRef.current) {
      isClosingRef.current = true;
      setIsClosing(true);
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        isClosingRef.current = false;
        setIsClosing(false);
        setMounted(false);
      }, CLOSE_ANIMATION_MS);
    }
  }, [open, mounted]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const requestClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      isClosingRef.current = false;
      setIsClosing(false);
      setMounted(false);
      onClose();
    }, CLOSE_ANIMATION_MS);
  }, [onClose]);

  const runAndClose = useCallback(
    (action: () => void) => {
      requestClose();
      if (actionTimerRef.current !== null) {
        window.clearTimeout(actionTimerRef.current);
      }
      actionTimerRef.current = window.setTimeout(() => {
        actionTimerRef.current = null;
        action();
      }, 25);
    },
    [requestClose],
  );

  const categoryById = useMemo(() => new Map(categories.map((cat) => [cat.id, cat])), [categories]);
  const shortcuts = useShortcutSelector((s) => s.customShortcuts);

  const allItems = useMemo<CommandItem[]>(() => {
    if (!open && !mounted) return [];
    const isDarkEffective =
      prefs.themeMode === 'dark' ||
      (prefs.themeMode === 'system' &&
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches);

    const actions: CommandItem[] = [
      {
        id: 'act-new-task',
        group: 'actions',
        title: t.cmdPaletteActionNewTask,
        subtitle: t.addTaskPlaceholder,
        keywords: 'new task add create gorev ekle yeni olustur',
        badge: formatShortcutDisplay(shortcuts.newTask || 'N'),
        icon: <Plus className="h-[15px] w-[15px]" />,
        onSelect: () => onNewTask(),
      },
      {
        id: 'act-toggle-sidebar',
        group: 'actions',
        title: t.cmdPaletteActionToggleSidebar,
        subtitle: prefs.sidebarCollapsed ? t.expandSidebar : t.collapseSidebar,
        keywords: 'sidebar minimal collapse expand menu kenar daralt genislet',
        badge: formatShortcutDisplay(shortcuts.toggleSidebar || 'Ctrl+B'),
        icon: <PanelLeft className="h-[15px] w-[15px]" />,
        onSelect: () => preferencesStore.toggleSidebarCollapsed(),
      },
      {
        id: 'act-toggle-theme',
        group: 'actions',
        title: t.cmdPaletteActionToggleTheme,
        subtitle: isDarkEffective ? t.lightMode : t.darkMode,
        keywords: 'dark light mode theme toggle koyu aydinlik acik gece gunduz tema',
        badge: formatShortcutDisplay(shortcuts.toggleThemeMode || 'Alt+T'),
        icon: isDarkEffective ? (
          <Sun className="h-[15px] w-[15px]" />
        ) : (
          <Moon className="h-[15px] w-[15px]" />
        ),
        onSelect: () => preferencesStore.setThemeMode(isDarkEffective ? 'light' : 'dark'),
      },
      {
        id: 'act-welcome-wizard',
        group: 'actions',
        title: t.welcomeReplayButton,
        subtitle: t.settingsNavGroupSystem,
        keywords: 'welcome wizard onboarding setup karsilama baslangic kurulum sihirbaz',
        icon: <Sparkles className="h-[15px] w-[15px]" />,
        onSelect: () => onOpenWelcomeWizard(),
      },
      {
        id: 'act-open-settings',
        group: 'actions',
        title: t.settings,
        subtitle: t.settingsTabAppearance,
        keywords: 'settings preferences config ayarlar tercihler',
        badge: formatShortcutDisplay(shortcuts.openSettings || 'Ctrl+,'),
        icon: <Settings className="h-[15px] w-[15px]" />,
        onSelect: () => onOpenSettings('appearance'),
      },
      {
        id: 'action-ai-daily-brief',
        group: 'actions',
        title: aiCopy.aiDailyBriefTitle,
        subtitle: aiCopy.aiDailyBriefAction,
        keywords: 'ai daily brief focus summary plan gunluk ozet odak yapay zeka',
        icon: <Sparkles className="h-[15px] w-[15px]" />,
        keepOpen: true,
        onSelect: () => void handleGenerateDailyBrief(),
      },
      ...(appLockEnabled && onLockAppNow
        ? [
            {
              id: 'act-lock-app',
              group: 'actions' as const,
              title: t.appLockCommandTitle,
              subtitle: t.appLockTitle,
              keywords: 'lock pin password security kilit sifre parola guvenlik',
              badge: formatShortcutDisplay('Ctrl+Shift+L'),
              icon: <Lock className="h-[15px] w-[15px]" />,
              onSelect: () => onLockAppNow(),
            },
          ]
        : []),
    ];

    const records: CommandItem[] = todos.map((todo) => {
      const cat = todo.categoryId ? categoryById.get(todo.categoryId) : undefined;
      const subParts: string[] = [];
      if (cat) subParts.push(cat.name);
      if (todo.dueDate) {
        subParts.push(todo.dueTime ? `${todo.dueDate} ${todo.dueTime}` : todo.dueDate);
      }
      if (todo.tags && todo.tags.length > 0) {
        subParts.push(todo.tags.map((tg) => `#${tg}`).join(' '));
      }
      return {
        id: `todo-${todo.id}`,
        group: 'records',
        title: todo.title,
        subtitle: subParts.join(' · ') || undefined,
        keywords: `${todo.title} ${todo.notes} ${cat?.name ?? ''} ${(todo.tags ?? []).join(' ')}`,
        badge: todo.completed
          ? t.completed
          : todo.priority === 'high'
            ? t.priorityHigh
            : todo.important
              ? t.important
              : undefined,
        icon: todo.completed ? (
          <CheckCircle2 className="h-[15px] w-[15px]" />
        ) : (
          <Circle className="h-[15px] w-[15px]" />
        ),
        onSelect: () => onSelectTodo(todo),
      };
    });

    const navigation: CommandItem[] = [
      {
        id: 'nav-all',
        group: 'navigation',
        title: t.allTasks,
        keywords: 'all tasks inbox tum gorevler',
        badge: prefs.showMenuCounts ? String(counts.smart.all) : undefined,
        icon: <Inbox className="h-[15px] w-[15px]" />,
        onSelect: () => onSelectView({ type: 'smart', id: 'all' }),
      },
      {
        id: 'nav-today',
        group: 'navigation',
        title: t.today,
        keywords: 'today daily bugun gunluk',
        badge: prefs.showMenuCounts ? String(counts.smart.today) : undefined,
        icon: <Sun className="h-[15px] w-[15px]" />,
        onSelect: () => onSelectView({ type: 'smart', id: 'today' }),
      },
      {
        id: 'nav-important',
        group: 'navigation',
        title: t.important,
        keywords: 'important star starred onemli yildiz',
        badge: prefs.showMenuCounts ? String(counts.smart.important) : undefined,
        icon: <Star className="h-[15px] w-[15px]" />,
        onSelect: () => onSelectView({ type: 'smart', id: 'important' }),
      },
      {
        id: 'nav-completed',
        group: 'navigation',
        title: t.completed,
        keywords: 'completed done finished tamamlanan biten',
        badge: prefs.showMenuCounts ? String(counts.smart.completed) : undefined,
        icon: <CheckCircle2 className="h-[15px] w-[15px]" />,
        onSelect: () => onSelectView({ type: 'smart', id: 'completed' }),
      },
      ...categories.map((cat) => ({
        id: `nav-cat-${cat.id}`,
        group: 'navigation' as const,
        title: cat.name,
        subtitle: t.categories,
        keywords: `category list kategori liste ${cat.name}`,
        badge: prefs.showMenuCounts ? String(counts.categories[cat.id] ?? 0) : undefined,
        icon: <Folder className="h-[15px] w-[15px]" />,
        onSelect: () => onSelectView({ type: 'category', id: cat.id }),
      })),
      {
        id: 'nav-layout-list',
        group: 'navigation',
        title: t.viewList,
        keywords: 'layout list view liste gorunum',
        badge: formatShortcutDisplay(shortcuts.viewList || 'Alt+1'),
        icon: <List className="h-[15px] w-[15px]" />,
        onSelect: () => onSelectLayout('list'),
      },
      {
        id: 'nav-layout-kanban',
        group: 'navigation',
        title: t.viewKanban,
        keywords: 'layout kanban board pano gorunum',
        badge: formatShortcutDisplay(shortcuts.viewKanban || 'Alt+2'),
        icon: <Columns3 className="h-[15px] w-[15px]" />,
        onSelect: () => onSelectLayout('kanban'),
      },
      {
        id: 'nav-layout-calendar',
        group: 'navigation',
        title: t.viewCalendar,
        keywords: 'layout calendar planner takvim gorunum',
        badge: formatShortcutDisplay(shortcuts.viewCalendar || 'Alt+3'),
        icon: <Calendar className="h-[15px] w-[15px]" />,
        onSelect: () => onSelectLayout('calendar'),
      },
      {
        id: 'nav-settings-appicon',
        group: 'navigation',
        title: t.settingsTabAppIcon,
        subtitle: t.settings,
        keywords: 'icon logo badge simge ikon uygulama ikonu',
        icon: <Shapes className="h-[15px] w-[15px]" />,
        onSelect: () => onOpenSettings('appIcon'),
      },
      {
        id: 'nav-settings-general',
        group: 'navigation',
        title: t.settingsTabGeneral,
        subtitle: t.settings,
        keywords: 'general workspace layout density tasks genel gorev gorunum yogunluk',
        icon: <SlidersHorizontal className="h-[15px] w-[15px]" />,
        onSelect: () => onOpenSettings('general'),
      },
      {
        id: 'nav-settings-language',
        group: 'navigation',
        title: t.settingsTabLanguage,
        subtitle: t.settings,
        keywords: 'language region locale calendar time dil bolge takvim saat',
        icon: <Globe className="h-[15px] w-[15px]" />,
        onSelect: () => onOpenSettings('language'),
      },
      {
        id: 'nav-settings-notifications',
        group: 'navigation',
        title: t.settingsTabNotifications,
        subtitle: t.settings,
        keywords: 'notifications reminders bildirim hatirlatma',
        icon: <Bell className="h-[15px] w-[15px]" />,
        onSelect: () => onOpenSettings('notifications'),
      },
      {
        id: 'nav-settings-shortcuts',
        group: 'navigation',
        title: t.keyboardShortcutsTitle,
        subtitle: t.settings,
        keywords: 'shortcuts hotkeys klavye kisayollar',
        icon: <Keyboard className="h-[15px] w-[15px]" />,
        onSelect: () => onOpenSettings('shortcuts'),
      },
      {
        id: 'nav-settings-accessibility',
        group: 'navigation',
        title: t.accessibilitySectionTitle,
        subtitle: t.settings,
        keywords: 'accessibility zoom contrast erisilebilirlik yakinlastirma kontrast',
        icon: <ZoomIn className="h-[15px] w-[15px]" />,
        onSelect: () => onOpenSettings('accessibility'),
      },
      {
        id: 'nav-settings-security',
        group: 'navigation',
        title: t.settingsTabSecurity,
        subtitle: t.settings,
        keywords: 'security lock pin password confirm delete guvenlik kilit sifre parola',
        icon: <Lock className="h-[15px] w-[15px]" />,
        onSelect: () => onOpenSettings('security'),
      },
      {
        id: 'nav-settings-data',
        group: 'navigation',
        title: t.dataAndBackupTitle,
        subtitle: t.settings,
        keywords: 'backup folder sync export import veri yedekleme klasor',
        icon: <Cloud className="h-[15px] w-[15px]" />,
        onSelect: () => onOpenSettings('data'),
      },
      {
        id: 'nav-settings-trash',
        group: 'navigation',
        title: t.tabTrash,
        subtitle: t.settings,
        keywords: 'trash deleted restore cop kutusu silinenler',
        icon: <Trash2 className="h-[15px] w-[15px]" />,
        onSelect: () => onOpenSettings('trash'),
      },
      {
        id: 'nav-settings-ai',
        group: 'navigation',
        title: aiCopy.tabLabel,
        subtitle: t.settingsNavGroupWorkspace,
        keywords:
          'local ai yapay zeka qwen gemma whisper omnilingual ollama voice dictation semantic search model',
        icon: <Sparkles className="h-[15px] w-[15px]" />,
        onSelect: () => onOpenSettings('ai'),
      },
      {
        id: 'nav-settings-system',
        group: 'navigation',
        title: t.settingsTabSystem,
        subtitle: t.settingsNavGroupSystem,
        keywords: 'system window tray startup updates sistem pencere tepsi guncelleme',
        icon: <Monitor className="h-[15px] w-[15px]" />,
        onSelect: () => onOpenSettings('system'),
      },
      {
        id: 'nav-settings-about',
        group: 'navigation',
        title: t.settingsTabAbout,
        subtitle: t.settingsNavGroupSystem,
        keywords: 'about legal privacy license hakkinda yasal gizlilik lisans',
        icon: <Shield className="h-[15px] w-[15px]" />,
        onSelect: () => onOpenSettings('about'),
      },
    ];

    const modeItems: Array<{ mode: ThemeMode; label: string; kw: string; icon: React.ReactNode }> =
      [
        {
          mode: 'light',
          label: t.lightMode,
          kw: 'light theme mode acik aydinlik tema mod',
          icon: <Sun className="h-[15px] w-[15px]" />,
        },
        {
          mode: 'dark',
          label: t.darkMode,
          kw: 'dark theme mode koyu karanlik gece tema mod',
          icon: <Moon className="h-[15px] w-[15px]" />,
        },
        {
          mode: 'system',
          label: t.systemMode,
          kw: 'system auto theme mode sistem otomatik tema mod',
          icon: <Monitor className="h-[15px] w-[15px]" />,
        },
      ];

    const themes: CommandItem[] = [
      ...modeItems.map((m) => ({
        id: `theme-mode-${m.mode}`,
        group: 'themes' as const,
        title: m.label,
        subtitle: t.appearanceModeTitle,
        keywords: m.kw,
        badge: prefs.themeMode === m.mode ? t.cmdPaletteActiveBadge : undefined,
        icon: m.icon,
        onSelect: () => preferencesStore.setThemeMode(m.mode),
      })),
      {
        id: 'theme-gradient-mode',
        group: 'themes' as const,
        title: t.appearanceGradientLabel,
        subtitle: t.colorThemeTitle,
        keywords: 'gradient theme gradyan renk gecis tema',
        badge: prefs.themeId === 'gradient' ? t.cmdPaletteActiveBadge : undefined,
        icon: <Sparkles className="h-[15px] w-[15px]" />,
        onSelect: () => preferencesStore.setThemeId('gradient'),
      },
      {
        id: 'theme-backdrop-opaque',
        group: 'themes' as const,
        title: t.appearanceBackdropOpaqueLabel,
        subtitle: t.appearanceWindowSurfaceTitle,
        keywords: 'opaque solid window surface opak standart pencere yuzey',
        badge:
          prefs.highContrast || prefs.windowBackdrop === 'none'
            ? t.cmdPaletteActiveBadge
            : undefined,
        icon: <Sparkles className="h-[15px] w-[15px]" />,
        onSelect: () => preferencesStore.setWindowBackdrop('none'),
      },
      ...(prefs.highContrast
        ? []
        : [
            {
              id: 'theme-backdrop-acrylic',
              group: 'themes' as const,
              title: t.appearanceBackdropAcrylicLabel,
              subtitle: t.appearanceWindowSurfaceTitle,
              keywords: 'windows acrylic glass blur transparent cam seffaf saydam pencere yuzey',
              badge: prefs.windowBackdrop === 'acrylic' ? t.cmdPaletteActiveBadge : undefined,
              icon: <Sparkles className="h-[15px] w-[15px]" />,
              onSelect: () => preferencesStore.setWindowBackdrop('acrylic'),
            },
            {
              id: 'theme-backdrop-mica',
              group: 'themes' as const,
              title: t.appearanceBackdropMicaLabel,
              subtitle: t.appearanceWindowSurfaceTitle,
              keywords: 'windows mica backdrop transparent cam seffaf saydam pencere yuzey',
              badge: prefs.windowBackdrop === 'mica' ? t.cmdPaletteActiveBadge : undefined,
              icon: <Sparkles className="h-[15px] w-[15px]" />,
              onSelect: () => preferencesStore.setWindowBackdrop('mica'),
            },
          ]),
      ...COLOR_THEME_PRESETS.map((preset) => {
        const tid = `palette-${preset.id}` as ThemeId;
        const isCurrent = prefs.themeId === tid;
        const label = getThemeDisplayName(preset.id, preset.labelEn);
        return {
          id: `theme-color-${preset.id}`,
          group: 'themes' as const,
          title: label,
          subtitle: t.colorThemeTitle,
          keywords: `theme color palette renk tema ${preset.id} ${label} ${preset.labelTr} ${preset.labelEn}`,
          badge: isCurrent ? t.cmdPaletteActiveBadge : undefined,
          icon: isCurrent ? (
            <Check className="h-[15px] w-[15px]" />
          ) : (
            <Palette className="h-[15px] w-[15px]" />
          ),
          onSelect: () => preferencesStore.setThemeId(tid),
        };
      }),
      {
        id: 'theme-appearance-page',
        group: 'themes',
        title: t.settingsTabAppearance,
        subtitle: t.settings,
        keywords: 'appearance density icon gorunum yogunluk ikon',
        icon: <Palette className="h-[15px] w-[15px]" />,
        onSelect: () => onOpenSettings('appearance'),
      },
    ];

    return [...actions, ...records, ...navigation, ...themes].map((item) => ({
      ...item,
      searchHaystack: foldLocaleSearchText(`${item.title} ${item.subtitle ?? ''} ${item.keywords}`),
    }));
  }, [
    aiCopy.aiDailyBriefAction,
    aiCopy.aiDailyBriefTitle,
    aiCopy.tabLabel,
    categories,
    categoryById,
    counts.categories,
    counts.smart.all,
    counts.smart.completed,
    counts.smart.important,
    counts.smart.today,
    handleGenerateDailyBrief,
    getThemeDisplayName,
    mounted,
    appLockEnabled,
    onLockAppNow,
    onNewTask,
    onOpenSettings,
    onOpenWelcomeWizard,
    onSelectLayout,
    onSelectTodo,
    onSelectView,
    open,
    prefs.highContrast,
    prefs.sidebarCollapsed,
    prefs.showMenuCounts,
    prefs.themeId,
    prefs.themeMode,
    prefs.windowBackdrop,
    shortcuts.newTask,
    shortcuts.openSettings,
    shortcuts.toggleSidebar,
    shortcuts.toggleThemeMode,
    shortcuts.viewCalendar,
    shortcuts.viewKanban,
    shortcuts.viewList,
    t,
    todos,
  ]);

  const { groupedSections, flatItems } = useMemo(() => {
    const folded = foldLocaleSearchText(query);
    const tokens = folded ? folded.split(/\s+/).filter(Boolean) : [];
    const hasQuery = tokens.length > 0;

    const filtered = hasQuery
      ? allItems.filter((item) => matchesCommandQuery(item.searchHaystack ?? '', tokens))
      : allItems;

    // Append verified local semantic matches that were not caught by exact lexical search,
    // explicitly labeled with the distinct semantic badge (never presented as exact match).
    const lexicalIds = new Set(filtered.map((item) => item.id));
    const semanticExtras: CommandItem[] = [];
    if (hasQuery && semanticMatchIds.length > 0) {
      const todoById = new Map(todos.map((td) => [td.id, td]));
      for (const tid of semanticMatchIds) {
        if (lexicalIds.has(`todo-${tid}`)) continue;
        const recordId = `record-todo-${tid}`;
        if (lexicalIds.has(recordId)) continue;
        const td = todoById.get(tid);
        if (!td || td.deletedAt) continue;
        semanticExtras.push({
          id: recordId,
          group: 'records',
          title: td.title,
          subtitle: td.dueDate ?? undefined,
          keywords: td.title,
          badge: aiCopy.semanticMatchBadge,
          icon: td.completed ? (
            <CheckCircle2 className="h-[15px] w-[15px] text-emerald-500" />
          ) : (
            <Sparkles className="h-[15px] w-[15px] text-[var(--app-accent-text)]" />
          ),
          onSelect: () => onSelectTodo(td),
        });
      }
    }
    const mergedFiltered = semanticExtras.length > 0 ? [...filtered, ...semanticExtras] : filtered;

    const groupMeta: Array<{ key: CommandGroupKey; label: string; limit: number }> = [
      { key: 'actions', label: t.cmdPaletteGroupActions, limit: hasQuery ? 12 : 6 },
      { key: 'records', label: t.cmdPaletteGroupRecords, limit: hasQuery ? 20 : 6 },
      { key: 'navigation', label: t.cmdPaletteGroupNavigation, limit: hasQuery ? 18 : 10 },
      { key: 'themes', label: t.cmdPaletteGroupThemes, limit: hasQuery ? 24 : 6 },
    ];

    const sections: Array<{ key: CommandGroupKey; label: string; items: CommandItem[] }> = [];
    const flat: CommandItem[] = [];

    for (const meta of groupMeta) {
      const bucket = mergedFiltered.filter((item) => item.group === meta.key).slice(0, meta.limit);
      if (bucket.length > 0) {
        sections.push({ key: meta.key, label: meta.label, items: bucket });
        for (const item of bucket) flat.push(item);
      }
    }

    return { groupedSections: sections, flatItems: flat };
  }, [
    aiCopy.semanticMatchBadge,
    allItems,
    onSelectTodo,
    query,
    semanticMatchIds,
    t.cmdPaletteGroupActions,
    t.cmdPaletteGroupNavigation,
    t.cmdPaletteGroupRecords,
    t.cmdPaletteGroupThemes,
    todos,
  ]);

  useEffect(() => {
    setActiveIndex((prev) => {
      if (flatItems.length === 0) return 0;
      return prev >= flatItems.length ? 0 : prev;
    });
  }, [flatItems.length]);

  useEffect(() => {
    const node = itemRefs.current[activeIndex];
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  useEffect(() => {
    if (!mounted) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        requestClose();
        return;
      }
      const paletteBinding = shortcuts.commandPalette || 'Ctrl+K';
      if (
        matchesShortcutEvent(e, paletteBinding) ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')
      ) {
        e.preventDefault();
        e.stopPropagation();
        requestClose();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (flatItems.length === 0) return;
        setActiveIndex((prev) => (prev + 1) % flatItems.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (flatItems.length === 0) return;
        setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
        return;
      }
      if (e.key === 'Enter') {
        if (flatItems.length === 0) return;
        const selected = flatItems[activeIndex];
        if (selected) {
          e.preventDefault();
          if (selected.keepOpen) {
            selected.onSelect();
          } else {
            runAndClose(selected.onSelect);
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [mounted, flatItems, activeIndex, requestClose, runAndClose, shortcuts.commandPalette]);

  if (!mounted) return null;

  let runningIndex = 0;
  const activeOptionId = flatItems[activeIndex]
    ? `cmd-palette-option-${flatItems[activeIndex].id}`
    : undefined;

  return (
    <div className="fixed inset-0 z-[75] flex items-start justify-center px-4 pt-[12vh]">
      <button
        type="button"
        tabIndex={-1}
        aria-label={t.closeMenu}
        data-testid="command-palette-backdrop"
        onClick={requestClose}
        className={`ag-modal-scrim fixed inset-0 border-0 bg-black/50 backdrop-blur-[2px] ${
          isClosing ? 'animate-cmd-backdrop-out' : 'animate-cmd-backdrop-in'
        }`}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.cmdPaletteAriaLabel}
        data-testid="command-palette"
        className={`app-menu-surface relative z-10 flex max-h-[70vh] w-full max-w-[560px] flex-col overflow-hidden rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-surface)] text-[var(--app-text)] shadow-2xl ${
          isClosing ? 'animate-cmd-panel-out' : 'animate-cmd-panel-in'
        }`}
      >
        <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-[var(--app-border)] px-3.5">
          <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--app-text-muted)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            data-testid="command-palette-input"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-listbox"
            aria-activedescendant={activeOptionId}
            aria-label={t.cmdPalettePlaceholder}
            placeholder={t.cmdPalettePlaceholder}
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 border-0 bg-transparent text-[14px] text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] outline-none focus:outline-none focus:ring-0"
          />
          <button
            type="button"
            onClick={requestClose}
            aria-label={t.closeMenu}
            className="shrink-0 cursor-pointer rounded-md border border-[var(--app-border)] bg-[var(--app-bg)] px-1.5 py-0.5 font-mono-tabular text-[11px] text-[var(--app-text-muted)] ag-hover-card-glow"
          >
            Esc
          </button>
        </div>

        <div className="ag-collapse" data-open={briefLoading || dailyBrief ? 'true' : 'false'}>
          <div className="ag-collapse-inner">
            {(briefLoading || dailyBrief) && (
              <div
                data-testid="cmd-palette-ai-brief"
                data-gradient-transparent="true"
                className="border-b border-[var(--app-border)] bg-[var(--app-accent)]/10 px-3.5 py-2.5 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 font-semibold text-[var(--app-accent-text)]">
                  <span className="inline-flex items-center gap-1.5">
                    {briefLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {aiCopy.aiDailyBriefTitle}
                    {dailyBrief?.model ? ` · ${dailyBrief.model}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      briefSeqRef.current += 1;
                      briefInFlightRef.current = false;
                      setBriefLoading(false);
                      setDailyBrief(null);
                    }}
                    className="cursor-pointer text-[11px] text-[var(--app-text-muted)] ag-hover-crisp"
                  >
                    {aiCopy.cancelButton}
                  </button>
                </div>
                {briefLoading ? (
                  <p className="text-[11px] text-[var(--app-text-muted)]">
                    {aiCopy.aiDailyBriefLoading}
                  </p>
                ) : (
                  dailyBrief && (
                    <>
                      <p className="text-[11.5px] leading-relaxed text-[var(--app-text)]">
                        {dailyBrief.summary}
                      </p>
                      {dailyBrief.focusOrder.length > 0 && (
                        <ol className="list-decimal ps-4 text-[11px] text-[var(--app-text-muted)] space-y-0.5">
                          {dailyBrief.focusOrder.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ol>
                      )}
                      {dailyBrief.needsSetup && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => runAndClose(() => onOpenSettings('ai'))}
                            className="app-accent-bg cursor-pointer rounded-md bg-[var(--app-accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--app-accent-fg)] transition-opacity ag-hover-accent-glow"
                          >
                            {aiCopy.openAiSettingsButton}
                          </button>
                        </div>
                      )}
                    </>
                  )
                )}
              </div>
            )}
          </div>
        </div>

        <div
          id="command-palette-listbox"
          role="listbox"
          aria-label={t.cmdPaletteAriaLabel}
          className="min-h-0 flex-1 overflow-y-auto p-2"
        >
          {groupedSections.length === 0 ? (
            <div
              data-testid="command-palette-empty"
              className="flex flex-col items-center justify-center py-10 text-center"
            >
              <p className="text-[13.5px] font-medium text-[var(--app-text-muted)]">
                {t.cmdPaletteNoResults}
              </p>
            </div>
          ) : (
            <div className="min-w-0 space-y-1.5">
              {groupedSections.map((section) => (
                <fieldset
                  key={section.key}
                  aria-label={section.label}
                  className="m-0 w-full min-w-0 border-0 p-0"
                >
                  <div className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                    {section.label}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    {section.items.map((item) => {
                      const idx = runningIndex;
                      runningIndex += 1;
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={item.id}
                          id={`cmd-palette-option-${item.id}`}
                          ref={(el) => {
                            itemRefs.current[idx] = el;
                          }}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          data-testid={`cmd-option-${item.id}`}
                          data-active={isActive ? 'true' : 'false'}
                          data-highlighted={isActive ? 'true' : undefined}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => {
                            if (item.keepOpen) {
                              item.onSelect();
                            } else {
                              runAndClose(item.onSelect);
                            }
                          }}
                          className="ag-menu-item py-2"
                        >
                          <span className="flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden">
                            <span
                              className={`flex h-[15px] w-[15px] shrink-0 items-center justify-center transition-colors ${
                                isActive
                                  ? 'text-[var(--app-accent-text)]'
                                  : 'text-[var(--app-text-muted)]'
                              }`}
                            >
                              {item.icon}
                            </span>
                            <span
                              className={`max-w-[62%] shrink-0 truncate text-[13.5px] ${
                                isActive
                                  ? 'font-semibold text-[var(--app-text)]'
                                  : 'font-medium text-[var(--app-text)]/85'
                              }`}
                            >
                              {item.title}
                            </span>
                            {item.subtitle && (
                              <span className="min-w-0 flex-1 truncate text-[12px] text-[var(--app-text-muted)]">
                                {item.subtitle}
                              </span>
                            )}
                          </span>
                          {item.badge && (
                            <span className="shrink-0 whitespace-nowrap rounded border border-[var(--app-border)] bg-[var(--app-bg)] px-1.5 py-0.5 font-mono-tabular text-[11px] text-[var(--app-text-muted)]">
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              ))}
            </div>
          )}
        </div>

        <div
          data-gradient-transparent="true"
          className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--app-border)] bg-[var(--app-surface-muted)]/55 px-3.5 py-2 text-[11.5px] text-[var(--app-text-muted)]"
        >
          <span className="truncate">{t.cmdPaletteFooterHint}</span>
          <span
            data-testid="command-palette-count"
            className="shrink-0 font-mono-tabular tabular-nums"
          >
            {flatItems.length} {t.cmdPaletteResultsCount}
          </span>
        </div>
      </div>
    </div>
  );
}
