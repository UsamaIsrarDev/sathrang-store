'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { LogoutAllDialog } from './LogoutAllDialog';

/** Log out of every device. When it works the guard of the account sends the customer home. */
export function DevicesSection() {
  const { signOutAll } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <section aria-labelledby="devices-heading" className="space-y-4">
      <h2 id="devices-heading" className="text-2xl">
        Devices
      </h2>
      <p className="max-w-xl text-muted">
        Signed in somewhere you no longer use, or lost a phone? Log out everywhere, then sign in again here.
      </p>
      <Button
        type="button"
        onClick={() => {
          signOutAll.reset();
          setOpen(true);
        }}
        className="border border-border-strong bg-transparent text-text hover:bg-surface"
      >
        Log out of all devices
      </Button>
      <LogoutAllDialog
        open={open}
        isWorking={signOutAll.isPending}
        error={signOutAll.error}
        onConfirm={() => signOutAll.mutate()}
        onClose={() => setOpen(false)}
      />
    </section>
  );
}
