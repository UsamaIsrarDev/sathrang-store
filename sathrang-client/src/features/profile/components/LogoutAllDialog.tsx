'use client';

import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { profileErrorMessage } from '../profile-form';

type Props = {
  open: boolean;
  isWorking: boolean;
  error: unknown;
  onConfirm: () => void;
  onClose: () => void;
};

/** The question before logging out everywhere. It says that this device is logged out too. */
export function LogoutAllDialog({ open, isWorking, error, onConfirm, onClose }: Props) {
  return (
    <Modal open={open} onClose={onClose} title="Log out of all devices?" dismissible={!isWorking}>
      <p className="text-sm">
        Every device where you are signed in, including this one, is logged out. You will need your email and password to
        sign in again.
      </p>

      {Boolean(error) && (
        <p role="alert" className="text-sm text-danger">
          {profileErrorMessage(error)}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-3 pt-2">
        <Button
          type="button"
          onClick={onClose}
          disabled={isWorking}
          className="border border-border-strong bg-transparent text-text hover:bg-surface"
        >
          Stay signed in
        </Button>
        <Button type="button" onClick={onConfirm} loading={isWorking} className="bg-danger hover:bg-danger/90">
          Log out everywhere
        </Button>
      </div>
    </Modal>
  );
}
