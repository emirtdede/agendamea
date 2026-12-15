import { createSelectorStore, useSelectorStore } from './createSelectorStore';

export interface PendingConfirmRequest {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'neutral';
  icon?: 'danger' | 'trash' | 'reset';
}

interface ConfirmDialogStoreState {
  request: PendingConfirmRequest | null;
}

let activeResolver: ((confirmed: boolean) => void) | null = null;

const baseStore = createSelectorStore<ConfirmDialogStoreState>(() => ({ request: null }));

export const confirmDialogStore = {
  ...baseStore,
  confirm(request: PendingConfirmRequest): Promise<boolean> {
    if (activeResolver) {
      activeResolver(false);
      activeResolver = null;
    }
    baseStore.patchState({ request });
    return new Promise<boolean>((resolve) => {
      activeResolver = resolve;
    });
  },
  resolve(confirmed: boolean) {
    const fn = activeResolver;
    activeResolver = null;
    baseStore.patchState({ request: null });
    if (fn) fn(confirmed);
  },
  isOpen(): boolean {
    return baseStore.getState().request !== null;
  },
};

export function useConfirmDialogRequest(): PendingConfirmRequest | null {
  return useSelectorStore(confirmDialogStore, (s) => s.request, Object.is);
}
