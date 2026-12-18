import { Button } from '@/components/ui/Button';
import { addressLines } from '@/features/checkout/checkout-state';
import { addressName, deleteBlockedReason } from '../address-form';
import type { Address } from '../types';

const LINK_BUTTON = 'bg-transparent px-2 text-primary underline hover:bg-transparent';

type Props = {
  address: Address;
  /** How many addresses the customer has: the only one can always be deleted. */
  total: number;
  /** An update of this address is running. */
  busy: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onMakeDefault: (kind: 'shipping' | 'billing') => void;
};

/** One saved address: what it says, where it is the default, and what can be done with it. */
export function AddressCard({ address, total, busy, onEdit, onDelete, onMakeDefault }: Props) {
  const blocked = deleteBlockedReason(address, total);
  const lines = addressLines(address);

  return (
    <li className="space-y-3 rounded-lg bg-surface p-5" aria-busy={busy}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-xl">{addressName(address)}</h2>
        {address.isDefaultShipping && (
          <span className="rounded-full bg-info-bg px-3 py-1 text-xs font-medium text-info">Default shipping</span>
        )}
        {address.isDefaultBilling && (
          <span className="rounded-full bg-info-bg px-3 py-1 text-xs font-medium text-info">Default billing</span>
        )}
      </div>

      <div>
        {lines.map((line, index) => (
          <p key={index} className={index === 0 ? 'font-medium' : 'text-sm'}>
            {line}
          </p>
        ))}
        {address.phone && <p className="text-sm text-muted">{address.phone}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-x-2 border-t border-border pt-3">
        <Button type="button" onClick={onEdit} disabled={busy} className={LINK_BUTTON}>
          Edit
        </Button>
        {!address.isDefaultShipping && (
          <Button type="button" onClick={() => onMakeDefault('shipping')} disabled={busy} className={LINK_BUTTON}>
            Make default shipping
          </Button>
        )}
        {!address.isDefaultBilling && (
          <Button type="button" onClick={() => onMakeDefault('billing')} disabled={busy} className={LINK_BUTTON}>
            Make default billing
          </Button>
        )}
        <Button
          type="button"
          onClick={onDelete}
          disabled={busy || blocked !== null}
          aria-describedby={blocked ? `blocked-${address.id}` : undefined}
          className="bg-transparent px-2 text-danger underline hover:bg-transparent"
        >
          Delete
        </Button>
      </div>
      {blocked && (
        <p id={`blocked-${address.id}`} className="text-sm text-muted">
          {blocked}
        </p>
      )}
    </li>
  );
}
