import { useId, type ComponentProps } from 'react';

type SelectProps = ComponentProps<'select'> & { label: string; error?: string };

/** A native select drawn like `Input`: same label, same error line, same border. */
export function Select({ label, error, children, ...props }: SelectProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className="w-full rounded-md border border-border-strong bg-surface-raised px-3 py-2.5 aria-invalid:border-danger"
        {...props}
      >
        {children}
      </select>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
