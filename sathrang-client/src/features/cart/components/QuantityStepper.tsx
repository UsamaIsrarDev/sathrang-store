import { cn } from '@/lib/utils/cn';

type Props = {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  min?: number;
};

const stepButton =
  'inline-flex min-h-11 min-w-11 items-center justify-center text-lg hover:bg-surface disabled:opacity-40';

export function QuantityStepper({ label, value, max, onChange, disabled, min = 1 }: Props) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'inline-flex items-center rounded-md border border-border-strong',
        disabled && 'opacity-60',
      )}
    >
      <button
        type="button"
        aria-label="Decrease quantity"
        className={stepButton}
        disabled={disabled || value <= min}
        onClick={() => onChange(value - 1)}
      >
        −
      </button>
      <span aria-live="polite" className="min-w-10 text-center tabular-nums">
        {value}
      </span>
      <button
        type="button"
        aria-label="Increase quantity"
        className={stepButton}
        disabled={disabled || value >= max}
        onClick={() => onChange(value + 1)}
      >
        +
      </button>
    </div>
  );
}
