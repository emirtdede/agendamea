import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { confirmDialogStore, useConfirmDialogRequest } from '../store/confirmDialogStore';
import { ConfirmDialog } from './ConfirmDialog';

export function ConfirmDialogHost() {
  const request = useConfirmDialogRequest();
  const { shouldRender, retainedValue } = useAnimatedPresence(request, 175);
  if (!shouldRender || !retainedValue) return null;

  return (
    <ConfirmDialog
      open={Boolean(request)}
      title={retainedValue.title}
      description={retainedValue.description}
      confirmLabel={retainedValue.confirmLabel}
      cancelLabel={retainedValue.cancelLabel}
      tone={retainedValue.tone ?? 'danger'}
      icon={retainedValue.icon}
      onConfirm={() => confirmDialogStore.resolve(true)}
      onCancel={() => confirmDialogStore.resolve(false)}
    />
  );
}
