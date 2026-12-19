import Link from 'next/link';
import { listHref, pageWindow, type ListParams } from '../list-params';

type Props = {
  basePath: string;
  params: ListParams;
  totalPages: number;
  query?: Record<string, string>;
};

const base = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border px-3 text-sm';

export function Pagination({ basePath, params, totalPages, query }: Props) {
  if (totalPages <= 1) return null;
  const href = (page: number) => listHref(basePath, { ...params, page }, query);

  return (
    <nav aria-label="Pages" className="mt-12 flex flex-wrap items-center justify-center gap-2">
      {params.page > 1 && (
        <Link href={href(params.page - 1)} rel="prev" className={`${base} border-border-strong`}>
          Previous
        </Link>
      )}
      {pageWindow(params.page, totalPages).map((entry, index) =>
        entry === 'gap' ? (
          <span key={`gap-${index}`} aria-hidden="true" className="px-1 text-muted">
            …
          </span>
        ) : (
          <Link
            key={entry}
            href={href(entry)}
            aria-label={`Page ${entry}`}
            aria-current={entry === params.page ? 'page' : undefined}
            className={
              entry === params.page
                ? `${base} border-primary bg-primary text-on-primary`
                : `${base} border-border-strong`
            }
          >
            {entry}
          </Link>
        ),
      )}
      {params.page < totalPages && (
        <Link href={href(params.page + 1)} rel="next" className={`${base} border-border-strong`}>
          Next
        </Link>
      )}
    </nav>
  );
}
