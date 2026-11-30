'use client';

import Link from 'next/link';
import { useId, useState, type ReactNode } from 'react';

import { Icon } from '@/components/icons';
import { useT } from '@/lib/i18n-client';

/*
 * Lists that can grow: a card with an optional title and toolbar (filters), a table on wide screens
 * and stacked cards on phones, sortable columns, pages of 10/25/50 rows, skeleton rows while loading
 * and an empty state. Sorting and paging work on the rows the page loaded (the same queries as
 * before); nothing here changes what anyone may read.
 */

export type SortDir = 'asc' | 'desc';
export type Sort = { key: string; dir: SortDir };

export type Column<R> = {
  key: string;
  header: ReactNode;
  cell: (row: R) => ReactNode;
  /** Makes the column sortable. */
  sortValue?: (row: R) => string | number | null | undefined;
  align?: 'left' | 'right';
  /** Extra classes for the cells (width, wrapping). */
  className?: string;
  /** How the column shows in the phone card: the bold title, the badge on the right, a labelled line, or not at all. */
  mobile?: 'title' | 'badge' | 'line' | 'hide';
  /** Leaves the column out of the table on narrower screens (it still shows in the phone cards). */
  hideBelow?: 'xl' | '2xl';
};

const visibility = (c: { hideBelow?: 'xl' | '2xl' }) => (c.hideBelow === 'xl' ? 'hidden xl:table-cell' : c.hideBelow === '2xl' ? 'hidden 2xl:table-cell' : '');

const PAGE_SIZES = [10, 25, 50];

function compare(a: string | number | null | undefined, b: string | number | null | undefined) {
  if (a === b) return 0;
  if (a === null || a === undefined || a === '') return 1;
  if (b === null || b === undefined || b === '') return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

export function DataTable<R>({
  label,
  rows,
  columns,
  rowKey,
  rowHref,
  title,
  toolbar,
  empty,
  initialSort,
  sort: controlledSort,
  onSortChange,
  pageSize: initialPageSize = 10,
  paginate = true,
  footer,
  skeletonRows = 5,
}: {
  /** Accessible name of the table. */
  label: string;
  /** null while loading. */
  rows: R[] | null;
  columns: Column<R>[];
  rowKey: (row: R) => string;
  /** Adds an "Open" link to every row. */
  rowHref?: (row: R) => string;
  title?: ReactNode;
  toolbar?: ReactNode;
  empty: ReactNode;
  initialSort?: Sort | null;
  /** Controlled sort (the page has its own sort buttons too). */
  sort?: Sort | null;
  onSortChange?: (sort: Sort) => void;
  pageSize?: number;
  /** Off when the server already pages the list ("Load more"). */
  paginate?: boolean;
  footer?: ReactNode;
  skeletonRows?: number;
}) {
  const { t } = useT();
  const [ownSort, setOwnSort] = useState<Sort | null>(initialSort ?? null);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(initialPageSize);
  const sizeId = useId();
  const sort = controlledSort !== undefined ? controlledSort : ownSort;

  const column = sort ? columns.find((c) => c.key === sort.key) : undefined;
  const sorted = rows && column?.sortValue ? [...rows].sort((a, b) => compare(column.sortValue!(a), column.sortValue!(b)) * (sort!.dir === 'asc' ? 1 : -1)) : rows;
  const total = sorted?.length ?? 0;
  const pages = paginate ? Math.max(1, Math.ceil(total / size)) : 1;
  const current = Math.min(page, pages - 1);
  const shown = sorted ? (paginate ? sorted.slice(current * size, current * size + size) : sorted) : null;

  function toggle(key: string) {
    const next: Sort = sort?.key === key ? { key, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' };
    if (onSortChange) onSortChange(next);
    if (controlledSort === undefined) setOwnSort(next);
    setPage(0);
  }

  const titleCol = columns.find((c) => c.mobile === 'title') ?? columns[0]!;
  const badgeCols = columns.filter((c) => c.mobile === 'badge');
  const lineCols = columns.filter((c) => c !== titleCol && !badgeCols.includes(c) && c.mobile !== 'hide');
  const open = t('web.table.open');

  return (
    <section aria-label={label} className="card animate-rise overflow-hidden">
      {(title || toolbar) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          {title && <h2 className="font-display text-base font-semibold text-ink">{title}</h2>}
          {toolbar && <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2">{toolbar}</div>}
        </div>
      )}

      {shown && shown.length === 0 ? (
        <div className="p-4 sm:p-6">{empty}</div>
      ) : (
        <>
          {/* Wide screens: a table. */}
          <div className="hidden overflow-x-auto md:block">
            <table className="data-table w-full text-left text-sm">
              <caption className="sr-only">{label}</caption>
              <thead className="bg-wash/60">
                <tr>
                  {columns.map((c) => {
                    const sortedBy = sort?.key === c.key ? sort.dir : null;
                    return (
                      <th
                        key={c.key}
                        scope="col"
                        aria-sort={sortedBy ? (sortedBy === 'asc' ? 'ascending' : 'descending') : c.sortValue ? 'none' : undefined}
                        className={`whitespace-nowrap px-4 py-3 first:pl-5 ${c.align === 'right' ? 'text-right' : ''} ${visibility(c)}`}
                      >
                        {c.sortValue ? (
                          <button
                            type="button"
                            onClick={() => toggle(c.key)}
                            className={`inline-flex items-center gap-1 rounded-md [letter-spacing:inherit] [text-transform:inherit] transition hover:text-ink ${sortedBy ? 'text-ink' : ''} ${c.align === 'right' ? 'flex-row-reverse' : ''}`}
                          >
                            {c.header}
                            <Icon name={sortedBy === 'desc' ? 'arrowDownSort' : sortedBy === 'asc' ? 'arrowUpSort' : 'sortable'} size={14} className={sortedBy ? 'text-brand-600' : 'opacity-50'} />
                          </button>
                        ) : (
                          c.header
                        )}
                      </th>
                    );
                  })}
                  {rowHref && (
                    <th scope="col" className="px-4 py-3 pr-5">
                      <span className="sr-only">{open}</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shown
                  ? shown.map((row) => (
                      <tr key={rowKey(row)} className="align-middle">
                        {columns.map((c) => (
                          <td key={c.key} className={`px-4 py-3.5 first:pl-5 ${c.align === 'right' ? 'text-right' : ''} ${visibility(c)} ${c.className ?? ''}`}>
                            {c.cell(row)}
                          </td>
                        ))}
                        {rowHref && (
                          <td className="px-4 py-3 pr-5 text-right">
                            <Link
                              href={rowHref(row)}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink-2 transition hover:border-brand-500 hover:text-brand-600"
                            >
                              {open}
                              <Icon name="chevronRight" size={14} />
                            </Link>
                          </td>
                        )}
                      </tr>
                    ))
                  : Array.from({ length: skeletonRows }, (_, i) => (
                      <tr key={i} aria-hidden>
                        {columns.map((c) => (
                          <td key={c.key} className={`px-4 py-4 first:pl-5 ${visibility(c)}`}>
                            <span className="skeleton block h-4 w-full max-w-[9rem] rounded-md" />
                          </td>
                        ))}
                        {rowHref && <td />}
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>

          {/* Phones: one card per row. */}
          <ul className="divide-y divide-line md:hidden">
            {shown
              ? shown.map((row) => (
                  <li key={rowKey(row)} className="grid gap-2.5 px-4 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 font-semibold text-ink [overflow-wrap:anywhere]">{titleCol.cell(row)}</div>
                      {badgeCols.length > 0 && <div className="flex shrink-0 flex-col items-end gap-1.5">{badgeCols.map((c) => <div key={c.key}>{c.cell(row)}</div>)}</div>}
                    </div>
                    {lineCols.length > 0 && (
                      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
                        {lineCols.map((c) => (
                          <div key={c.key} className="contents">
                            <dt className="text-muted">{c.header}</dt>
                            <dd className="min-w-0 text-right text-ink-2 [overflow-wrap:anywhere]">{c.cell(row)}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                    {rowHref && (
                      <Link href={rowHref(row)} className="mt-1 inline-flex items-center justify-center gap-1 rounded-full border border-line px-3 py-2 text-sm font-semibold text-ink-2 transition hover:border-brand-500 hover:text-brand-600">
                        {open}
                        <Icon name="chevronRight" size={15} />
                      </Link>
                    )}
                  </li>
                ))
              : Array.from({ length: Math.min(skeletonRows, 3) }, (_, i) => (
                  <li key={i} aria-hidden className="grid gap-2 px-4 py-4">
                    <span className="skeleton block h-5 w-2/3 rounded-md" />
                    <span className="skeleton block h-4 w-full rounded-md" />
                    <span className="skeleton block h-4 w-1/2 rounded-md" />
                  </li>
                ))}
          </ul>
        </>
      )}

      {shown && total > 0 && (paginate || footer) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm sm:px-5">
          {paginate ? (
            <>
              <p className="num text-muted" aria-live="polite">
                {t('web.table.range', { from: current * size + 1, to: Math.min(total, current * size + size), total })}
              </p>
              <div className="flex items-center gap-3">
                {total > PAGE_SIZES[0]! && (
                  <label htmlFor={sizeId} className="flex items-center gap-2 text-muted">
                    <span className="hidden sm:inline">{t('web.table.rowsPerPage')}</span>
                    <select
                      id={sizeId}
                      value={size}
                      onChange={(e) => {
                        setSize(Number(e.target.value));
                        setPage(0);
                      }}
                      className="rounded-lg border border-line bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-brand-500"
                    >
                      {PAGE_SIZES.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPage(current - 1)}
                    disabled={current === 0}
                    aria-label={t('web.table.previous')}
                    className="grid h-9 w-9 place-items-center rounded-lg border border-line text-ink-2 transition hover:border-brand-500 hover:text-brand-600 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Icon name="arrowLeft" size={16} />
                  </button>
                  <span className="num min-w-14 text-center text-muted">
                    {current + 1} / {pages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage(current + 1)}
                    disabled={current >= pages - 1}
                    aria-label={t('web.table.next')}
                    className="grid h-9 w-9 place-items-center rounded-lg border border-line text-ink-2 transition hover:border-brand-500 hover:text-brand-600 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Icon name="arrowRight" size={16} />
                  </button>
                </div>
              </div>
            </>
          ) : (
            footer
          )}
        </div>
      )}
    </section>
  );
}

/**
 * A row of filter buttons (one is on). Optional counts come from rows already loaded.
 */
export function FilterTabs<K extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { key: K; label: string; count?: number }[];
  value: K;
  onChange: (key: K) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-wash p-1">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.key)}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
              on ? 'bg-surface text-ink shadow-soft ring-1 ring-line' : 'text-muted hover:text-ink'
            }`}
          >
            {o.label}
            {o.count !== undefined && <span className={`num rounded-full px-1.5 text-xs ${on ? 'bg-brand-50 text-brand-600' : 'bg-line/70 text-muted'}`}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
