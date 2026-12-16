import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils/cn';

type ButtonProps = ComponentProps<'button'> & { loading?: boolean };

export function Button({ loading, disabled, className, children, ...props }: ButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      aria-busy={loading}
      className={cn(
        'min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60',
        className,
      )}
      {...props}
    >
      {loading ? 'Please wait…' : children}
    </button>
  );
}
