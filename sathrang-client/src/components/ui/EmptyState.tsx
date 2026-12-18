import Link from 'next/link';

type Props = {
  title: string;
  description?: string;
  action?: { href: string; label: string };
};

export function EmptyState({ title, description, action }: Props) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <h2 className="text-2xl">{title}</h2>
      {description && <p className="max-w-prose text-muted">{description}</p>}
      {action && (
        <Link
          href={action.href}
          className="mt-2 inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}
