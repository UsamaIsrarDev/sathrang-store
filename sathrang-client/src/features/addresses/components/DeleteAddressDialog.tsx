'use client';

import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { addressErrorMessage, addressName } from '../address-form';
import type { Address } from '../types';

type Props = {
  address: Address | null;
  isDeleting: boolean;
  error: unknown;
  onConfirm: () => void;
  onClose: () => void;
};

/** The question before a delete. It names the address, as UI_DESIGN asks of a destructive action. */
export function DeleteAddressDialog({ address, isDeleting, error, onConfirm, onClose }: Props) {
  return (
    <Modal
      open={address !== null}
      onClose={onClose}
      title={address ? `Delete “${addressName(address)}”?` : 'Delete address?'}
      dismissible={!isDeleting}
    >
      <p className="text-sm">
        The address is removed from your account. Orders you already placed keep the address they were sent to.
      </p>

      {Boolean(error) && (
        <p role="alert" className="text-sm text-danger">
          {addressErrorMessage(error)}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-3 pt-2">
        <Button
          type="button"
          onClick={onClose}
          disabled={isDeleting}
          className="border border-border-strong bg-transparent text-text hover:bg-surface"
        >
          Keep address
        </Button>
        <Button type="button" onClick={onConfirm} loading={isDeleting} className="bg-danger hover:bg-danger/90">
          Delete address
        </Button>
      </div>
    </Modal>
  );
}
