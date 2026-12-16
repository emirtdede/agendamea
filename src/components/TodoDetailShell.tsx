import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import type { Category, Todo, TodoPatch } from '../types';

const TodoDetailPanel = React.lazy(() =>
  import('./TodoDetailPanel').then((m) => ({ default: m.TodoDetailPanel })),
);

const EXIT_DURATION_MS = 210;

function isReducedMotionActive(): boolean {
  if (
    typeof document !== 'undefined' &&
    (document.documentElement.classList.contains('reduce-motion') ||
      document.documentElement.classList.contains('reduced-motion'))
  ) {
    return true;
  }
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return true;
  }
  return false;
}

interface TodoDetailShellProps {
  todo: Todo | null;
  hidden?: boolean;
  categories: Category[];
  todayStr: string;
  onClose: () => void;
  onUpdate: (id: string, patch: TodoPatch, options?: { keepalive?: boolean }) => Promise<boolean>;
  onToggleComplete?: (id: string, completed: boolean) => void;
  onDelete: (id: string) => void;
  onAddSubtask: (todoId: string, title: string) => Promise<boolean>;
  onToggleSubtask: (todoId: string, subtaskId: string, completed: boolean) => Promise<void>;
  onRenameSubtask?: (todoId: string, subtaskId: string, title: string) => Promise<void>;
  onDeleteSubtask: (todoId: string, subtaskId: string) => Promise<void>;
}

/**
 * Coordinates silky enter AND exit transitions for the Task Detail Panel across
 * both mobile/tablet slide-over drawers and desktop split-pane widths.
 */
export const TodoDetailShell = React.memo(function TodoDetailShell({
  todo,
  hidden = false,
  categories,
  todayStr,
  onClose,
  onUpdate,
  onToggleComplete,
  onDelete,
  onAddSubtask,
  onToggleSubtask,
  onRenameSubtask,
  onDeleteSubtask,
}: TodoDetailShellProps) {
  const { t } = useI18n();
  const [renderedTodo, setRenderedTodo] = useState<Todo | null>(() => (hidden ? null : todo));
  const [phase, setPhase] = useState<'closed' | 'entering' | 'open' | 'closing'>(() =>
    !hidden && todo ? 'open' : 'closed',
  );
  const phaseRef = useRef<'closed' | 'entering' | 'open' | 'closing'>(phase);
  const renderedTodoRef = useRef<Todo | null>(renderedTodo);
  const exitTimerRef = useRef<number | null>(null);
  const enterRafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      if (enterRafRef.current !== null) {
        window.cancelAnimationFrame(enterRafRef.current);
        enterRafRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const setPhaseSync = (next: 'closed' | 'entering' | 'open' | 'closing') => {
      phaseRef.current = next;
      setPhase(next);
    };
    const setRenderedTodoSync = (next: Todo | null) => {
      renderedTodoRef.current = next;
      setRenderedTodo(next);
    };
    const clearExitTimer = () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
    const clearEnterRaf = () => {
      if (enterRafRef.current !== null) {
        window.cancelAnimationFrame(enterRafRef.current);
        enterRafRef.current = null;
      }
    };

    if (hidden) {
      clearExitTimer();
      clearEnterRaf();
      setRenderedTodoSync(null);
      setPhaseSync('closed');
      return;
    }

    if (todo) {
      clearExitTimer();
      setRenderedTodoSync(todo);
      if (phaseRef.current === 'closed' || phaseRef.current === 'closing') {
        clearEnterRaf();
        if (isReducedMotionActive()) {
          setPhaseSync('open');
        } else {
          setPhaseSync('entering');
          enterRafRef.current = window.requestAnimationFrame(() => {
            enterRafRef.current = window.requestAnimationFrame(() => {
              enterRafRef.current = null;
              setPhaseSync('open');
            });
          });
        }
      }
      return;
    }

    // todo became null: smoothly animate out if currently mounted
    clearEnterRaf();
    if (
      renderedTodoRef.current &&
      phaseRef.current !== 'closing' &&
      phaseRef.current !== 'closed'
    ) {
      clearExitTimer();
      if (isReducedMotionActive()) {
        setRenderedTodoSync(null);
        setPhaseSync('closed');
      } else {
        setPhaseSync('closing');
        exitTimerRef.current = window.setTimeout(() => {
          exitTimerRef.current = null;
          setRenderedTodoSync(null);
          setPhaseSync('closed');
        }, EXIT_DURATION_MS);
      }
    }
  }, [todo, hidden]);

  if (!renderedTodo || phase === 'closed') return null;

  const isClosing = phase === 'closing';
  const isCollapsedWidth = phase === 'entering' || phase === 'closing';

  return (
    <>
      <button
        type="button"
        aria-label={t.closeMenu}
        onClick={onClose}
        className={`${
          isClosing ? 'animate-fade-out pointer-events-none' : 'animate-fade-in'
        } ag-modal-scrim fixed inset-x-0 top-10 bottom-0 z-20 bg-black/35 lg:hidden`}
      />
      <div
        data-testid="todo-detail-shell"
        data-phase={phase}
        className={`lg:relative lg:h-full lg:shrink-0 lg:overflow-hidden lg:transition-[width] lg:duration-200 lg:ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isCollapsedWidth ? 'lg:w-0' : 'lg:w-[368px] xl:w-[392px]'
        }`}
      >
        <Suspense fallback={null}>
          <TodoDetailPanel
            todo={renderedTodo}
            categories={categories}
            todayStr={todayStr}
            isClosing={isClosing}
            onClose={onClose}
            onUpdate={onUpdate}
            onToggleComplete={onToggleComplete}
            onDelete={onDelete}
            onAddSubtask={onAddSubtask}
            onToggleSubtask={onToggleSubtask}
            onRenameSubtask={onRenameSubtask}
            onDeleteSubtask={onDeleteSubtask}
          />
        </Suspense>
      </div>
    </>
  );
});
