'use client';

import { useRouter } from 'next/navigation';
import { useId } from 'react';
import { listHref, SORT_OPTIONS, type ListParams } from '../list-params';

type Props = { basePath: string; params: ListParams; query?: Record<string, string> };

export function SortSelect({ basePath, params, query }: Props) {
  const router = useRouter();
  const id = useId();
  return (
    <div className="flex items-center gap-2 text-sm">
      <label htmlFor={id}>Sort by</label>
      <select
        id={id}
        value={params.sort}
        // A new sort starts again from page 1.
        onChange={(event) =>
          router.push(
            listHref(basePath, { sort: event.target.value as ListParams['sort'], page: 1 }, query),
          )
        }
        className="min-h-11 rounded-md border border-border-strong bg-surface-raised px-3"
      >
        {SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
