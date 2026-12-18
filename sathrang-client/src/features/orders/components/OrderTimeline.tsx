import { formatDate } from '@/lib/utils/format-date';
import type { TimelineStep } from '../detail-state';

/** Where the order has been. The current step is named for screen readers, not only marked. */
export function OrderTimeline({ steps }: { steps: TimelineStep[] }) {
  return (
    <ol className="space-y-3">
      {steps.map((step) => (
        <li
          key={step.status}
          aria-current={step.state === 'current' ? 'step' : undefined}
          className="flex items-start gap-3 text-sm"
        >
          <span
            aria-hidden="true"
            className={`mt-1 size-3 shrink-0 rounded-full border-2 ${
              step.state === 'upcoming' ? 'border-border-strong' : 'border-primary bg-primary'
            }`}
          />
          <div className={step.state === 'upcoming' ? 'text-muted' : undefined}>
            <p className={step.state === 'current' ? 'font-medium' : undefined}>
              {step.label}
              {step.state === 'current' && <span className="sr-only"> (current status)</span>}
            </p>
            {step.date && <p className="text-muted">{formatDate(step.date)}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
