'use client';

import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { cancelErrorMessage } from '../detail-state';

type Props = {
  open: boolean;
  number: number;
  isCancelling: boolean;
  error: unknown;
  onConfirm: () => void;
  onClose: () => void;
};

/** The question before a cancel. It names the order, as UI_DESIGN asks of a destructive action. */
export function CancelOrderDialog({ open, number, isCancelling, error, onConfirm, onClose }: Props) {
  return (
    <Modal open={open} onClose={onClose} title={`Cancel order #${number}?`} dismissible={!isCancelling}>
      <p className="text-sm">
        The payment is cancelled, you are not charged, and the items go back in stock. This cannot be undone. To buy them
        again, add them to your cart once more.
      </p>

      {Boolean(error) && (
        <p role="alert" className="text-sm text-danger">
          {cancelErrorMessage(error)}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-3 pt-2">
        <Button
          type="button"
          onClick={onClose}
          disabled={isCancelling}
          className="border border-border-strong bg-transparent text-text hover:bg-surface"
        >
          Keep order
        </Button>
        <Button type="button" onClick={onConfirm} loading={isCancelling} className="bg-danger hover:bg-danger/90">
          Cancel order
        </Button>
      </div>
    </Modal>
  );
}
