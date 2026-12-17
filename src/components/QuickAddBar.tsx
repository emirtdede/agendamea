import {
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Flag,
  Folder,
  Loader2,
  Mic,
  Plus,
  Search,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { aiClient } from '../api/aiClient';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { localizeAiError } from '../i18n/core/aiCopy';
import { useI18n } from '../i18n/I18nContext';
import { usePreferencesSelector } from '../store/preferencesStore';
import { workspaceUiStore } from '../store/workspaceUiStore';
import type { Category, Priority } from '../types';
import type { AiParsedTaskDraft } from '../types/ai';
import { startOfflineVoiceCapture, type VoiceCaptureSession } from '../utils/audioRecorder';
import { createClientId } from '../utils/id';
import {
  addDaysToDateString,
  formatTodoDateSchedule,
  matchesLocaleQuery,
  normalizeDateRange,
} from '../utils/todoLogic';
import { ColorDot } from './ColorDot';
import { DatePickerField } from './DatePickerField';

interface QuickAddBarProps {
  inputRef: React.RefObject<HTMLInputElement | null>;
  categories: Category[];
  todayStr: string;
  defaultCategoryId: string | null;
  defaultImportant: boolean;
  defaultDueDate: string | null;
  onAdd: (payload: {
    id?: string;
    title: string;
    notes?: string;
    priority: Priority;
    startDate?: string | null;
    dueDate: string | null;
    dueTime?: string | null;
    tags?: string[];
    subtasks?: Array<{ title: string; completed?: boolean }>;
    categoryId: string | null;
    important: boolean;
  }) => Promise<unknown>;
}

const PRIORITY_CYCLE: Priority[] = ['normal', 'high', 'low'];

export const QuickAddBar = React.memo(function QuickAddBar({
  inputRef,
  categories,
  todayStr,
  defaultCategoryId,
  defaultImportant,
  defaultDueDate,
  onAdd,
}: QuickAddBarProps) {
  const { t, lang, meta, aiCopy } = useI18n();
  const defaultPriority = usePreferencesSelector((s) => s.defaultPriority, Object.is);
  const timeFormat = usePreferencesSelector((s) => s.timeFormat, Object.is);
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<Priority>(defaultPriority);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [isStartingVoice, setIsStartingVoice] = useState(false);
  const [isTranscribingVoice, setIsTranscribingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isAiBusy, setIsAiBusy] = useState(false);
  const [aiDraft, setAiDraft] = useState<AiParsedTaskDraft | null>(null);
  const [aiNotice, setAiNotice] = useState<{ text: string; needsSetup?: boolean } | null>(null);
  const voiceSessionRef = useRef<VoiceCaptureSession | null>(null);
  const aiActionLockRef = useRef(false);
  const lastVoiceTriggerAtRef = useRef(0);
  const lastParseTriggerAtRef = useRef(0);
  const aiParseSeqRef = useRef(0);
  const titleRef = useRef(title);
  titleRef.current = title;

  useEffect(() => {
    setPriority(defaultPriority);
  }, [defaultPriority]);

  const [startDate, setStartDate] = useState<string | null>(null);
  const [dueDateOverride, setDueDateOverride] = useState<string | null | undefined>(undefined);
  const [dueTime, setDueTime] = useState<string | null>(null);
  const [categoryOverride, setCategoryOverride] = useState<string | null | undefined>(undefined);
  const [isCatMenuOpen, setIsCatMenuOpen] = useState(false);
  const [isDatePopoverOpen, setIsDatePopoverOpen] = useState(false);
  const [catSearchQuery, setCatSearchQuery] = useState('');
  const [catHighlightedIdx, setCatHighlightedIdx] = useState(-1);
  const [datePopoverPos, setDatePopoverPos] = useState<{
    left: number;
    top: number;
    origin: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  }>({ left: 0, top: 0, origin: 'top-left' });
  const [catMenuPos, setCatMenuPos] = useState<{
    left: number;
    top: number;
    origin: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  }>({ left: 0, top: 0, origin: 'top-left' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const catMenuRef = useRef<HTMLDivElement>(null);
  const catPortalRef = useRef<HTMLDivElement>(null);
  const catListRef = useRef<HTMLDivElement>(null);
  const catSearchRef = useRef<HTMLInputElement>(null);
  const catTriggerRef = useRef<HTMLButtonElement>(null);
  const wasCatMenuOpenRef = useRef(false);
  const datePopoverRef = useRef<HTMLDivElement>(null);
  const datePortalRef = useRef<HTMLDivElement>(null);
  const isSubmittingRef = useRef(false);
  const pendingTodoIdRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      voiceSessionRef.current?.cancel();
      voiceSessionRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!isRecordingVoice) {
      setRecordingSeconds(0);
      return;
    }
    setRecordingSeconds(0);
    const interval = window.setInterval(() => {
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRecordingVoice]);

  const finishVoiceCapture = useCallback(async () => {
    const session = voiceSessionRef.current;
    if (!session || aiActionLockRef.current) return;
    aiActionLockRef.current = true;
    voiceSessionRef.current = null;
    setIsRecordingVoice(false);
    setIsTranscribingVoice(true);
    setIsAiBusy(true);
    try {
      const audio = await session.stop();
      if (audio.durationMs < 250) {
        if (isMountedRef.current) {
          setAiNotice({ text: aiCopy.errAudioTooShort, needsSetup: false });
        }
        return;
      }
      if (!audio.hadSpeech || !audio.wavBase64) {
        if (isMountedRef.current) {
          setAiNotice({ text: aiCopy.errNoSpeechDetected, needsSetup: false });
        }
        return;
      }
      const result = await aiClient.transcribeWav(audio.wavBase64, lang);
      if (!isMountedRef.current) return;
      const cleanText = result.text.trim();
      if (cleanText) {
        const prevTitle = titleRef.current.trim();
        const combinedText = prevTitle ? `${prevTitle} ${cleanText}` : cleanText;
        titleRef.current = combinedText;
        setTitle(combinedText);
        setAiDraft(null);
        inputRef.current?.focus();
        const fallbackNotice = result.fallbackNotice
          ? { text: aiCopy.limitationVoiceAfrican, needsSetup: false }
          : null;
        setAiNotice(fallbackNotice);

        // Automatically run local AI Smart Parse after voice dictation when Task Assistant is ready:
        // fixes dictation spelling errors and extracts date/time/priority/selective subtasks in one flow.
        if (combinedText.length >= 3 && aiClient.isSupported()) {
          const snap = await aiClient.getSnapshot(false).catch(() => null);
          if (isMountedRef.current && snap?.capabilitiesReady.task_assist) {
            setIsTranscribingVoice(false);
            const reqSeq = ++aiParseSeqRef.current;
            try {
              const draft = await aiClient.parseTask(combinedText, lang, todayStr);
              if (isMountedRef.current && aiParseSeqRef.current === reqSeq) {
                const corrected = draft.correctedInput?.trim();
                if (
                  corrected &&
                  corrected !== combinedText &&
                  titleRef.current.trim() === combinedText
                ) {
                  titleRef.current = corrected;
                  setTitle(corrected);
                }
                setAiDraft(draft);
              }
            } catch (parseErr) {
              // Keep the dictated text intact even if Smart Parse fails transiently
              if (isMountedRef.current && aiParseSeqRef.current === reqSeq && !fallbackNotice) {
                setAiNotice(localizeAiError(parseErr, aiCopy));
              }
            }
          }
        }
      } else {
        setAiNotice({ text: aiCopy.errNoSpeechDetected, needsSetup: false });
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setAiNotice(localizeAiError(err, aiCopy));
    } finally {
      aiActionLockRef.current = false;
      lastVoiceTriggerAtRef.current = 0;
      if (isMountedRef.current) {
        setIsTranscribingVoice(false);
        setIsAiBusy(false);
      }
    }
  }, [lang, todayStr, inputRef, aiCopy]);

  const handleToggleVoiceDictation = useCallback(async () => {
    if (isRecordingVoice && voiceSessionRef.current) {
      await finishVoiceCapture();
      return;
    }

    const now = Date.now();
    // Lightweight double-click guard without blocking back-to-back dictations
    if (aiActionLockRef.current || now - lastVoiceTriggerAtRef.current < 350) {
      return;
    }
    lastVoiceTriggerAtRef.current = now;

    if (!aiClient.isSupported()) {
      setAiNotice({ text: aiCopy.aiNotInstalledPrompt, needsSetup: true });
      return;
    }

    aiActionLockRef.current = true;
    setIsStartingVoice(true);
    try {
      const snap = await aiClient.getSnapshot(false);
      if (!isMountedRef.current) return;
      const voiceReady =
        snap.capabilitiesReady.voice_dictation_general ||
        snap.capabilitiesReady.voice_dictation_low_resource;
      if (!voiceReady) {
        setAiNotice({ text: aiCopy.aiNotInstalledPrompt, needsSetup: true });
        return;
      }
      setAiNotice(null);
      const session = await startOfflineVoiceCapture({
        maxDurationMs: 60_000,
        silenceStopMs: 1_600,
        noSpeechTimeoutMs: 8_000,
        onAutoStop: () => {
          void finishVoiceCapture();
        },
      });
      if (!isMountedRef.current) {
        session.cancel();
        return;
      }
      voiceSessionRef.current = session;
      setIsRecordingVoice(true);
    } catch (err) {
      if (isMountedRef.current) {
        setAiNotice(localizeAiError(err, aiCopy));
      }
    } finally {
      aiActionLockRef.current = false;
      if (isMountedRef.current) {
        setIsStartingVoice(false);
      }
    }
  }, [isRecordingVoice, finishVoiceCapture, aiCopy]);

  const handleAiSmartParse = useCallback(async () => {
    const raw = title.trim();
    const now = Date.now();
    if (
      !raw ||
      isRecordingVoice ||
      isAiBusy ||
      aiActionLockRef.current ||
      now - lastParseTriggerAtRef.current < 1200
    ) {
      return;
    }
    lastParseTriggerAtRef.current = now;
    setAiDraft(null);
    if (!aiClient.isSupported()) {
      setAiNotice({ text: aiCopy.aiNotInstalledPrompt, needsSetup: true });
      return;
    }
    const reqSeq = ++aiParseSeqRef.current;
    aiActionLockRef.current = true;
    setIsAiBusy(true);
    try {
      const draft = await aiClient.parseTask(raw, lang, todayStr);
      if (isMountedRef.current && aiParseSeqRef.current === reqSeq) {
        const corrected = draft.correctedInput?.trim();
        if (corrected && corrected !== raw && titleRef.current.trim() === raw) {
          titleRef.current = corrected;
          setTitle(corrected);
        }
        setAiNotice(null);
        setAiDraft(draft);
      }
    } catch (err) {
      if (!isMountedRef.current || aiParseSeqRef.current !== reqSeq) return;
      setAiNotice(localizeAiError(err, aiCopy));
    } finally {
      // ALWAYS release the single-flight lock even if handleSubmit invalidated reqSeq in-flight
      aiActionLockRef.current = false;
      if (isMountedRef.current) {
        setIsAiBusy(false);
      }
    }
  }, [title, isRecordingVoice, isAiBusy, lang, todayStr, aiCopy]);

  const effectiveCategoryId = categoryOverride !== undefined ? categoryOverride : defaultCategoryId;
  const effectiveDueDate = dueDateOverride !== undefined ? dueDateOverride : defaultDueDate;

  const handleApplyAiDraft = useCallback(async () => {
    if (!aiDraft || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    try {
      await onAdd({
        id: createClientId(),
        title: aiDraft.title,
        notes: aiDraft.notes.trim() || undefined,
        priority: aiDraft.priority,
        dueDate: aiDraft.dueDate ?? effectiveDueDate,
        dueTime: aiDraft.dueTime,
        tags: aiDraft.tags.length > 0 ? aiDraft.tags : undefined,
        subtasks:
          aiDraft.subtasks.length > 0
            ? aiDraft.subtasks.map((st) => ({ title: st, completed: false }))
            : undefined,
        categoryId: effectiveCategoryId,
        important: defaultImportant || aiDraft.priority === 'high',
      });
      if (isMountedRef.current) {
        aiParseSeqRef.current += 1;
        titleRef.current = '';
        setTitle('');
        setAiDraft(null);
        setAiNotice(null);
      }
    } catch {
      // Error feedback already shown inside onAdd; retain draft for safe retry
    } finally {
      isSubmittingRef.current = false;
      if (isMountedRef.current) setIsSubmitting(false);
    }
  }, [aiDraft, onAdd, effectiveDueDate, effectiveCategoryId, defaultImportant]);

  const showCatSearch = categories.length > 8;
  const filteredCatEntries = useMemo(() => {
    const base: Array<{ id: string | null; name: string; color?: string }> = [
      { id: null, name: t.uncategorized },
      ...categories.map((cat) => ({ id: cat.id, name: cat.name, color: cat.color })),
    ];
    const q = catSearchQuery.trim();
    if (!q) return base;
    return base.filter((entry) => matchesLocaleQuery(entry.name, q));
  }, [categories, catSearchQuery, t.uncategorized]);

  const computePortalPos = useCallback(
    (
      anchorEl: HTMLElement | null,
      portalEl: HTMLElement | null,
      fallbackW: number,
      fallbackH: number,
    ) => {
      if (!anchorEl) return null;
      const rect = anchorEl.getBoundingClientRect();
      const pad = 8;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const panelW = portalEl?.offsetWidth || fallbackW;
      const panelH = portalEl?.offsetHeight || fallbackH;
      const isRtl = document.documentElement.dir === 'rtl';

      let left = isRtl ? rect.right - panelW : rect.left;
      const alignEnd = isRtl || left + panelW > vw - pad;
      if (!isRtl && left + panelW > vw - pad) {
        left = rect.right - panelW;
      }
      left = Math.min(Math.max(pad, left), Math.max(pad, vw - panelW - pad));

      const spaceBelow = vh - rect.bottom - pad - 6;
      const spaceAbove = rect.top - pad - 6;
      const openUpward = spaceBelow < panelH && spaceAbove > spaceBelow;
      const top = openUpward
        ? Math.max(pad, rect.top - panelH - 6)
        : Math.min(Math.max(pad, vh - panelH - pad), rect.bottom + 6);

      const origin: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' =
        openUpward && alignEnd
          ? 'bottom-right'
          : openUpward
            ? 'bottom-left'
            : alignEnd
              ? 'top-right'
              : 'top-left';

      return { left, top, origin };
    },
    [],
  );

  const updateDatePopoverPos = useCallback(() => {
    const next = computePortalPos(datePopoverRef.current, datePortalRef.current, 256, 300);
    if (next) setDatePopoverPos(next);
  }, [computePortalPos]);

  const updateCatMenuPos = useCallback(() => {
    const next = computePortalPos(catMenuRef.current, catPortalRef.current, 210, 240);
    if (next) setCatMenuPos(next);
  }, [computePortalPos]);

  useLayoutEffect(() => {
    if (!isDatePopoverOpen) return;
    updateDatePopoverPos();
    const raf = window.requestAnimationFrame(updateDatePopoverPos);
    return () => window.cancelAnimationFrame(raf);
  }, [isDatePopoverOpen, updateDatePopoverPos]);

  const filteredCatCount = filteredCatEntries.length;
  useLayoutEffect(() => {
    if (!isCatMenuOpen) return;
    void filteredCatCount;
    updateCatMenuPos();
    const raf = window.requestAnimationFrame(updateCatMenuPos);
    return () => window.cancelAnimationFrame(raf);
  }, [isCatMenuOpen, filteredCatCount, updateCatMenuPos]);

  useEffect(() => {
    if (!isCatMenuOpen) {
      wasCatMenuOpenRef.current = false;
      setCatSearchQuery('');
      setCatHighlightedIdx(-1);
      return;
    }
    if (!wasCatMenuOpenRef.current) {
      wasCatMenuOpenRef.current = true;
      const selIdx = filteredCatEntries.findIndex((entry) => entry.id === effectiveCategoryId);
      setCatHighlightedIdx(Math.max(selIdx, 0));
      if (showCatSearch) {
        window.requestAnimationFrame(() => catSearchRef.current?.focus());
      }
    }
  }, [isCatMenuOpen, showCatSearch, filteredCatEntries, effectiveCategoryId]);

  useEffect(() => {
    if (!isCatMenuOpen || catHighlightedIdx < 0) return;
    const itemEl = catListRef.current?.querySelector<HTMLElement>(
      `[data-cat-idx="${catHighlightedIdx}"]`,
    );
    itemEl?.scrollIntoView?.({ block: 'nearest' });
  }, [isCatMenuOpen, catHighlightedIdx]);

  useEffect(() => {
    void defaultCategoryId;
    setCategoryOverride(undefined);
  }, [defaultCategoryId]);

  useEffect(() => {
    void defaultDueDate;
    setDueDateOverride(undefined);
    setStartDate(null);
    setDueTime(null);
  }, [defaultDueDate]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === effectiveCategoryId) ?? null,
    [categories, effectiveCategoryId],
  );

  useEffect(() => {
    if (!isCatMenuOpen && !isDatePopoverOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node | null;
      const inDatePickerPortal =
        target instanceof Element && Boolean(target.closest('[data-ag-datepicker-portal="true"]'));
      if (inDatePickerPortal) return;
      if (
        isCatMenuOpen &&
        target &&
        !catMenuRef.current?.contains(target) &&
        !catPortalRef.current?.contains(target)
      ) {
        setIsCatMenuOpen(false);
      }
      if (
        isDatePopoverOpen &&
        target &&
        !datePopoverRef.current?.contains(target) &&
        !datePortalRef.current?.contains(target)
      ) {
        setIsDatePopoverOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.querySelector('[data-ag-datepicker-portal="true"]')) return;
        e.preventDefault();
        e.stopPropagation();
        if (isCatMenuOpen) {
          setIsCatMenuOpen(false);
          window.requestAnimationFrame(() => catTriggerRef.current?.focus());
        }
        if (isDatePopoverOpen) {
          setIsDatePopoverOpen(false);
        }
        return;
      }
      if (!isCatMenuOpen || filteredCatEntries.length === 0) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setCatHighlightedIdx((prev) => (prev + 1) % filteredCatEntries.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setCatHighlightedIdx(
          (prev) => (prev - 1 + filteredCatEntries.length) % filteredCatEntries.length,
        );
      } else if (e.key === 'Home' && document.activeElement !== catSearchRef.current) {
        e.preventDefault();
        setCatHighlightedIdx(0);
      } else if (e.key === 'End' && document.activeElement !== catSearchRef.current) {
        e.preventDefault();
        setCatHighlightedIdx(filteredCatEntries.length - 1);
      } else if (e.key === 'Enter' && catHighlightedIdx >= 0) {
        const picked = filteredCatEntries[catHighlightedIdx];
        if (picked) {
          e.preventDefault();
          setCategoryOverride(picked.id);
          setIsCatMenuOpen(false);
          window.requestAnimationFrame(() => catTriggerRef.current?.focus());
        }
      }
    };
    const handleViewportChange = (e?: Event) => {
      if (
        e?.target instanceof Node &&
        (catPortalRef.current?.contains(e.target) || datePortalRef.current?.contains(e.target))
      ) {
        return;
      }
      if (isDatePopoverOpen) updateDatePopoverPos();
      if (isCatMenuOpen) updateCatMenuPos();
    };
    document.addEventListener('mousedown', handleOutside, true);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [
    isCatMenuOpen,
    isDatePopoverOpen,
    filteredCatEntries,
    catHighlightedIdx,
    updateCatMenuPos,
    updateDatePopoverPos,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;
    const trimmed = title.trim();
    if (!trimmed) return;

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    const id = pendingTodoIdRef.current ?? createClientId('todo');
    pendingTodoIdRef.current = id;
    const normalizedDates = normalizeDateRange(startDate, effectiveDueDate);

    try {
      await onAdd({
        id,
        title: trimmed,
        priority,
        startDate: normalizedDates.startDate,
        dueDate: normalizedDates.dueDate,
        dueTime,
        categoryId: effectiveCategoryId,
        important: defaultImportant,
      });
      if (!isMountedRef.current) return;
      aiParseSeqRef.current += 1;
      setAiDraft(null);
      titleRef.current = '';
      setTitle('');
      setPriority(defaultPriority);
      setStartDate(null);
      setDueDateOverride(undefined);
      setDueTime(null);
      setCategoryOverride(undefined);
      setIsDatePopoverOpen(false);
      pendingTodoIdRef.current = null;
    } catch {
      // Retain draft for safe idempotent retry
    } finally {
      isSubmittingRef.current = false;
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const cyclePriority = () => {
    const idx = PRIORITY_CYCLE.indexOf(priority);
    const nextPriority = PRIORITY_CYCLE[(idx + 1) % PRIORITY_CYCLE.length];
    if (nextPriority) setPriority(nextPriority);
  };

  const tomorrowStr = useMemo(() => addDaysToDateString(todayStr, 1), [todayStr]);

  const cycleQuickDate = () => {
    if (!effectiveDueDate && !startDate) {
      setDueDateOverride(todayStr);
    } else if (effectiveDueDate === todayStr && !startDate) {
      setDueDateOverride(tomorrowStr);
    } else {
      setStartDate(null);
      setDueDateOverride(null);
    }
  };

  const scheduleInfo = useMemo(
    () =>
      formatTodoDateSchedule(
        startDate,
        effectiveDueDate,
        todayStr,
        meta.intlLocale,
        {
          today: t.today,
          tomorrow: t.tomorrow,
          yesterday: t.yesterday,
        },
        dueTime,
        timeFormat,
      ),
    [
      startDate,
      effectiveDueDate,
      dueTime,
      timeFormat,
      todayStr,
      meta.intlLocale,
      t.today,
      t.tomorrow,
      t.yesterday,
    ],
  );

  const dateLabel = scheduleInfo ? scheduleInfo.label : t.dateButton;
  const hasAnyDate = Boolean(startDate || effectiveDueDate);
  const priorityText =
    priority === 'high' ? t.priorityHigh : priority === 'low' ? t.priorityLow : t.priorityNormal;
  const datePopoverPresence = useAnimatedPresence(isDatePopoverOpen, 140);
  const catMenuPresence = useAnimatedPresence(isCatMenuOpen, 140);

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] transition-colors duration-150 focus-within:border-[var(--app-border-strong)]"
    >
      <div className="flex items-center gap-2.5 px-3.5 py-2.5 @[520px]:gap-3 @[520px]:px-4 @[520px]:py-3">
        <Plus className="h-5 w-5 shrink-0 text-[var(--app-accent-text)]" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          value={title}
          onChange={(e) => {
            titleRef.current = e.target.value;
            setTitle(e.target.value);
          }}
          maxLength={300}
          placeholder={t.addTaskPlaceholder}
          aria-label={t.addTaskPlaceholder}
          className="min-w-0 flex-1 bg-transparent text-[15px] text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] focus:outline-none"
        />
        {isRecordingVoice && (
          <span
            data-testid="quickadd-voice-timer"
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/12 px-1.5 py-0.5 font-mono-tabular text-[11px] font-medium text-rose-700 dark:text-rose-400"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" />
            {`${Math.floor(recordingSeconds / 60)}:${String(recordingSeconds % 60).padStart(2, '0')}`}
          </span>
        )}
        <button
          type="button"
          data-testid="quickadd-voice-btn"
          disabled={isAiBusy || isStartingVoice}
          aria-busy={isStartingVoice || isTranscribingVoice}
          onClick={() => void handleToggleVoiceDictation()}
          aria-label={isRecordingVoice ? aiCopy.quickAddMicListening : aiCopy.quickAddMicTitle}
          title={isRecordingVoice ? aiCopy.quickAddMicListening : aiCopy.quickAddMicTitle}
          className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors disabled:cursor-wait disabled:opacity-65 ${
            isRecordingVoice
              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 animate-pulse'
              : isStartingVoice || isTranscribingVoice
                ? 'text-[var(--app-accent-text)]'
                : 'text-[var(--app-text-muted)] ag-hover-crisp'
          }`}
        >
          {isRecordingVoice ? (
            <Square className="h-3.5 w-3.5 fill-current" />
          ) : isStartingVoice || isTranscribingVoice ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
        </button>
        {title.trim().length >= 3 && (
          <button
            type="button"
            data-testid="quickadd-ai-parse-btn"
            disabled={isAiBusy || isRecordingVoice || isStartingVoice}
            onClick={() => void handleAiSmartParse()}
            aria-label={aiCopy.quickAddAiParseTitle}
            title={aiCopy.quickAddAiParseTitle}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--app-accent-text)] ag-hover-crisp disabled:opacity-45"
          >
            {isAiBusy && !isTranscribingVoice ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
          </button>
        )}
        <button
          type="submit"
          disabled={!title.trim() || isSubmitting}
          className="app-accent-bg shrink-0 cursor-pointer rounded-lg px-4 py-1.5 text-sm font-medium whitespace-nowrap ag-hover-accent-glow disabled:cursor-not-allowed disabled:opacity-50"
          style={{ backgroundColor: 'var(--app-accent)', color: 'var(--app-accent-fg)' }}
        >
          {t.addButton}
        </button>
      </div>

      {/* Smoothly animated, theme-coherent inset AI notice (matches Glass/Acrylic/Black/Ocean surfaces) */}
      <div className="ag-collapse" data-open={aiNotice ? 'true' : 'false'}>
        <div className="ag-collapse-inner">
          {aiNotice && (
            <div className="px-3 pb-2.5">
              <div
                data-testid="quickadd-ai-notice"
                data-gradient-transparent="true"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--app-border)]/75 bg-[var(--app-surface-muted)]/45 px-3 py-2 text-[11.5px] text-[var(--app-text-muted)]"
              >
                <span className="inline-flex min-w-0 flex-1 items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
                  <span className="min-w-0 leading-snug">{aiNotice.text}</span>
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  {aiNotice.needsSetup && (
                    <button
                      type="button"
                      onClick={() => {
                        setAiNotice(null);
                        workspaceUiStore.openSettings('ai');
                      }}
                      className="cursor-pointer rounded-md border border-[var(--app-accent)]/35 bg-[var(--app-accent)]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--app-accent-text)] transition-colors duration-150 ag-hover-crisp"
                    >
                      {aiCopy.openAiSettingsButton}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setAiNotice(null)}
                    aria-label={t.closeMenu}
                    className="flex h-5 w-5 cursor-pointer items-center justify-center text-[var(--app-text-muted)] transition-colors ag-hover-crisp"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Smoothly animated, theme-coherent inset AI task draft preview */}
      <div className="ag-collapse" data-open={aiDraft ? 'true' : 'false'}>
        <div className="ag-collapse-inner">
          {aiDraft && (
            <div className="px-3 pb-2.5">
              <div
                data-testid="quickadd-ai-draft-preview"
                data-gradient-transparent="true"
                className="space-y-2 rounded-lg border border-[var(--app-accent)]/35 bg-[var(--app-accent)]/10 px-3 py-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--app-accent-text)]">
                    <Sparkles className="h-3.5 w-3.5" />
                    {aiCopy.aiDraftPreviewTitle} · {aiDraft.modelUsed}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAiDraft(null)}
                    className="cursor-pointer text-[var(--app-text-muted)] ag-hover-crisp"
                    aria-label={aiCopy.cancelButton}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="font-semibold text-[var(--app-text)]">{aiDraft.title}</p>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--app-text-muted)]">
                  <span>
                    {aiDraft.priority === 'high'
                      ? t.priorityHigh
                      : aiDraft.priority === 'low'
                        ? t.priorityLow
                        : t.priorityNormal}
                  </span>
                  {aiDraft.dueDate && <span>· {aiDraft.dueDate}</span>}
                  {aiDraft.dueTime && <span>{aiDraft.dueTime}</span>}
                  {aiDraft.tags.map((tg) => (
                    <span key={tg} className="text-[var(--app-accent-text)]">
                      #{tg}
                    </span>
                  ))}
                </div>
                {aiDraft.notes.trim() && (
                  <p className="text-[11px] leading-snug text-[var(--app-text-muted)]">
                    {aiDraft.notes.trim()}
                  </p>
                )}
                {aiDraft.subtasks.length > 0 && (
                  <ul className="space-y-0.5 ps-3.5 text-[11px] list-disc text-[var(--app-text-muted)]">
                    {Array.from(new Set(aiDraft.subtasks)).map((st) => (
                      <li key={st}>{st}</li>
                    ))}
                  </ul>
                )}
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setAiDraft(null)}
                    className="cursor-pointer rounded-md border border-[var(--app-border)] px-2.5 py-1 text-[11px] text-[var(--app-text-muted)] transition-colors ag-hover-crisp"
                  >
                    {aiCopy.cancelButton}
                  </button>
                  <button
                    type="button"
                    data-testid="quickadd-ai-apply-btn"
                    onClick={() => void handleApplyAiDraft()}
                    className="app-accent-bg cursor-pointer rounded-md bg-[var(--app-accent)] px-3 py-1 text-[11px] font-semibold text-[var(--app-accent-fg)] transition-opacity ag-hover-accent-glow"
                  >
                    {aiCopy.aiApplyDraftButton}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div
        data-gradient-transparent="true"
        className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-b-xl border-t border-[var(--app-border)] bg-[var(--app-surface-muted)]/60 px-3.5 py-2 text-xs @[520px]:gap-x-4 @[520px]:px-4"
      >
        <div ref={datePopoverRef} className="relative inline-flex items-center gap-1">
          <button
            type="button"
            onClick={cycleQuickDate}
            aria-label={`${t.dateButton}: ${dateLabel}`}
            className={`inline-flex cursor-pointer items-center gap-1.5 py-0.5 font-medium whitespace-nowrap transition-colors ${
              hasAnyDate
                ? 'text-[var(--app-accent-text)]'
                : 'text-[var(--app-text-muted)] ag-hover-surface'
            }`}
          >
            <Calendar className="h-3.5 w-3.5 shrink-0" />
            <span>{dateLabel}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsDatePopoverOpen((prev) => !prev)}
            aria-expanded={isDatePopoverOpen}
            aria-label={`${t.startDateLabel} - ${t.dueDateLabel}`}
            title={`${t.startDateLabel} / ${t.dueDateLabel}`}
            className={`inline-flex h-5 w-5 cursor-pointer items-center justify-center transition-colors ${
              isDatePopoverOpen || (startDate && effectiveDueDate)
                ? 'text-[var(--app-accent-text)]'
                : 'text-[var(--app-text-muted)] ag-hover-crisp'
            }`}
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-180 ${
                isDatePopoverOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {datePopoverPresence.shouldRender &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                ref={datePortalRef}
                role="dialog"
                aria-label={`${t.startDateLabel} - ${t.dueDateLabel}`}
                data-testid="quickadd-date-popover"
                data-menu-origin={datePopoverPos.origin}
                style={{
                  position: 'fixed',
                  left: `${datePopoverPos.left}px`,
                  top: `${datePopoverPos.top}px`,
                  zIndex: 110,
                }}
                className={`app-menu-surface ag-menu-panel max-h-[calc(100vh-16px)] w-64 max-w-[calc(100vw-16px)] space-y-2.5 overflow-y-auto p-3 ${
                  datePopoverPresence.isClosing
                    ? 'animate-context-menu-out pointer-events-none'
                    : 'animate-context-menu'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-semibold text-[var(--app-text)]">
                    {t.dateButton}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsDatePopoverOpen(false)}
                    aria-label={t.closeMenu}
                    className="cursor-pointer text-[var(--app-text-muted)] ag-hover-crisp"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStartDate(null);
                      setDueDateOverride(todayStr);
                    }}
                    className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                      !startDate && effectiveDueDate === todayStr
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text)]'
                        : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text-muted)] ag-hover-card-glow'
                    }`}
                  >
                    {t.today}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStartDate(null);
                      setDueDateOverride(tomorrowStr);
                    }}
                    className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                      !startDate && effectiveDueDate === tomorrowStr
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text)]'
                        : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-text-muted)] ag-hover-card-glow'
                    }`}
                  >
                    {t.tomorrow}
                  </button>
                  {hasAnyDate && (
                    <button
                      type="button"
                      onClick={() => {
                        setStartDate(null);
                        setDueDateOverride(null);
                        setDueTime(null);
                      }}
                      className="ms-auto cursor-pointer px-2 py-1 text-[11px] font-medium text-[var(--app-text-muted)] ag-hover-glow"
                    >
                      {t.clearDate}
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  <div>
                    <label
                      htmlFor="quick-add-start-date"
                      className="mb-1 block text-[11px] font-medium text-[var(--app-text-muted)]"
                    >
                      {t.startDateLabel}
                    </label>
                    <DatePickerField
                      id="quick-add-start-date"
                      testId="quick-add-start-date"
                      value={startDate ?? ''}
                      onChange={(val) => setStartDate(val || null)}
                      ariaLabel={t.startDateLabel}
                      hideInlineClear
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="quick-add-due-date"
                      className="mb-1 block text-[11px] font-medium text-[var(--app-text-muted)]"
                    >
                      {t.dueDateLabel}
                    </label>
                    <DatePickerField
                      id="quick-add-due-date"
                      testId="quick-add-due-date"
                      value={effectiveDueDate ?? ''}
                      onChange={(val) => {
                        const nextVal = val || null;
                        setDueDateOverride(nextVal);
                        if (!nextVal && !startDate) setDueTime(null);
                      }}
                      ariaLabel={t.dueDateLabel}
                      hideInlineClear
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="quick-add-due-time"
                      className="mb-1 flex items-center gap-1 text-[11px] font-medium text-[var(--app-text-muted)]"
                    >
                      <Clock className="h-3 w-3 shrink-0" />
                      <span>{t.dueTimeLabel}</span>
                    </label>
                    <input
                      id="quick-add-due-time"
                      type="time"
                      value={dueTime ?? ''}
                      onChange={(e) => {
                        const val = e.target.value || null;
                        setDueTime(val);
                        if (val && !effectiveDueDate && !startDate) {
                          setDueDateOverride(todayStr);
                        }
                      }}
                      aria-label={t.dueTimeLabel}
                      className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 text-xs text-[var(--app-text)] focus:border-[var(--app-border-strong)]"
                    />
                  </div>
                </div>

                <p className="text-[11px] leading-snug text-[var(--app-text-muted)]">
                  {t.optionalDateHint}
                </p>
              </div>,
              document.body,
            )}
        </div>

        <button
          type="button"
          onClick={cyclePriority}
          data-testid="quick-add-priority-btn"
          aria-label={`${t.priorityLabel}: ${priorityText}`}
          className="inline-flex cursor-pointer items-center gap-1.5 py-0.5 font-medium whitespace-nowrap transition-colors ag-hover-surface"
          style={{ color: `var(--app-priority-${priority}-text)` }}
        >
          <Flag
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: `var(--app-priority-${priority})` }}
          />
          <span>
            {t.priorityLabel}: {priorityText}
          </span>
        </button>

        {categories.length > 0 && (
          <div ref={catMenuRef} className="relative">
            <button
              ref={catTriggerRef}
              type="button"
              onClick={() => setIsCatMenuOpen((prev) => !prev)}
              aria-expanded={isCatMenuOpen}
              aria-haspopup="listbox"
              aria-label={`${t.categories}: ${selectedCategory?.name ?? t.uncategorized}`}
              className="inline-flex cursor-pointer items-center gap-1.5 py-0.5 font-medium whitespace-nowrap text-[var(--app-text-muted)] ag-hover-surface"
            >
              {selectedCategory ? (
                <ColorDot color={selectedCategory.color} size="xs" />
              ) : (
                <Folder className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="max-w-[120px] truncate">
                {selectedCategory?.name ?? t.uncategorized}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                  isCatMenuOpen ? 'rotate-180 text-[var(--app-text)]' : ''
                }`}
              />
            </button>

            {catMenuPresence.shouldRender &&
              typeof document !== 'undefined' &&
              createPortal(
                <div
                  ref={catPortalRef}
                  role="listbox"
                  aria-label={t.categories}
                  data-testid="quickadd-category-menu"
                  data-menu-origin={catMenuPos.origin}
                  style={{
                    position: 'fixed',
                    left: `${catMenuPos.left}px`,
                    top: `${catMenuPos.top}px`,
                    zIndex: 110,
                  }}
                  className={`app-menu-surface ag-menu-panel min-w-[200px] max-w-[min(280px,calc(100vw-16px))] ${
                    catMenuPresence.isClosing
                      ? 'animate-context-menu-out pointer-events-none'
                      : 'animate-context-menu'
                  }`}
                >
                  {showCatSearch && (
                    <div className="ag-menu-search">
                      <Search className="h-3.5 w-3.5 shrink-0 text-[var(--app-text-muted)]" />
                      <input
                        ref={catSearchRef}
                        type="text"
                        value={catSearchQuery}
                        onChange={(e) => {
                          setCatSearchQuery(e.target.value);
                          setCatHighlightedIdx(0);
                        }}
                        placeholder={t.searchPlaceholder || 'Search...'}
                        aria-label={t.searchPlaceholder || 'Search...'}
                        className="w-full min-w-0 bg-transparent text-xs text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] outline-none"
                      />
                      {catSearchQuery && (
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setCatSearchQuery('');
                            setCatHighlightedIdx(0);
                            catSearchRef.current?.focus();
                          }}
                          aria-label={t.clearSearch}
                          className="shrink-0 cursor-pointer text-[var(--app-text-muted)] ag-hover-crisp"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  )}

                  <div
                    ref={catListRef}
                    className="max-h-[min(15rem,calc(100vh-120px))] space-y-0.5 overflow-y-auto p-1.5"
                  >
                    {filteredCatEntries.length === 0 ? (
                      <div className="px-3 py-3 text-center text-xs text-[var(--app-text-muted)]">
                        {t.cmdPaletteNoResults}
                      </div>
                    ) : (
                      filteredCatEntries.map((entry, idx) => {
                        const selected = effectiveCategoryId === entry.id;
                        const highlighted = idx === catHighlightedIdx;
                        return (
                          <button
                            key={entry.id ?? '__uncategorized__'}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            data-cat-idx={idx}
                            data-selected={selected ? 'true' : undefined}
                            data-highlighted={highlighted ? 'true' : undefined}
                            onMouseEnter={() => setCatHighlightedIdx(idx)}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setCategoryOverride(entry.id);
                              setIsCatMenuOpen(false);
                              window.requestAnimationFrame(() => catTriggerRef.current?.focus());
                            }}
                            className="ag-menu-item font-medium"
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              {entry.color && <ColorDot color={entry.color} size="xs" />}
                              <span className="truncate" title={entry.name}>
                                {entry.name}
                              </span>
                            </span>
                            {selected && (
                              <Check className="ms-2 h-3.5 w-3.5 shrink-0 text-[var(--app-accent-text)]" />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>,
                document.body,
              )}
          </div>
        )}

        <span className="ms-auto hidden text-[11px] text-[var(--app-text-muted)] @[540px]:inline">
          {t.instantSaveBadge}
        </span>
      </div>
    </form>
  );
});
