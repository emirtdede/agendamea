import { confirmDialogStore, useConfirmDialogRequest } from '../store/confirmDialogStore';
import { ConfirmDialog } from './ConfirmDialog';

export function ConfirmDialogHost() {
  const request = useConfirmDialogRequest();
  if (!request) return null;

  return (
    <ConfirmDialog
      open={true}
      title={request.title}
      description={request.description}
      confirmLabel={request.confirmLabel}
      cancelLabel={request.cancelLabel}
      tone={request.tone ?? 'danger'}
      icon={request.icon}
      onConfirm={() => confirmDialogStore.resolve(true)}
      onCancel={() => confirmDialogStore.resolve(false)}
    />
  );
}
