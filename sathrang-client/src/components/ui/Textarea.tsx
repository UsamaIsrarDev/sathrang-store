import { useId, type ComponentProps } from 'react';

type TextareaProps = ComponentProps<'textarea'> & { label: string; error?: string };

export function Textarea({ label, error, ...props }: TextareaProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <textarea
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className="w-full rounded-md border border-border-strong bg-surface-raised px-3 py-2.5 aria-invalid:border-danger"
        {...props}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
