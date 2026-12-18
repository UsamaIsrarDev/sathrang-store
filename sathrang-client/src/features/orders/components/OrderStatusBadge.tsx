import { statusLabel, statusTone, type StatusTone } from '../status';
import type { OrderStatus } from '../types';

const TONE: Record<StatusTone, string> = {
  neutral: 'bg-surface text-muted',
  info: 'bg-info-bg text-info',
  success: 'bg-success-bg text-success',
  warning: 'bg-warning-bg text-warning',
  danger: 'bg-danger-bg text-danger',
};

/** The status in words (colour alone is not enough) on a coloured background. */
export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${TONE[statusTone(status)]}`}>
      {statusLabel(status)}
    </span>
  );
}
