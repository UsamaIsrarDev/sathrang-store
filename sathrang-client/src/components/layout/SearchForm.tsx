import { useId } from 'react';
import { SEARCH_MAX_LENGTH } from '@/features/catalog/search';

type Props = { defaultValue?: string; onSubmit?: () => void; className?: string };

/**
 * The search box. A plain form with GET: it works without scripts, and Enter opens
 * `/search?q=`. Suggestions while typing need an API endpoint that does not exist yet.
 */
export function SearchForm({ defaultValue = '', onSubmit, className }: Props) {
  const id = useId();
  return (
    <form action="/search" method="get" role="search" onSubmit={onSubmit} className={className}>
      <label htmlFor={id} className="sr-only">
        Search the shop
      </label>
      <div className="flex">
        <input
          id={id}
          type="search"
          name="q"
          defaultValue={defaultValue}
          maxLength={SEARCH_MAX_LENGTH}
          placeholder="Search"
          autoComplete="off"
          className="min-h-11 w-full min-w-0 rounded-s-md border border-e-0 border-border-strong bg-surface-raised px-3"
        />
        <button
          type="submit"
          className="min-h-11 rounded-e-md bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover"
        >
          Search
        </button>
      </div>
    </form>
  );
}
