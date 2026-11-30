'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { Icon, type IconName } from '@/components/icons';

// Building blocks for every signed-in area (customer, driver, staff). Colours come from the design
// tokens (docs/DESIGN.md) and follow the device theme.

export function Card({
  title,
  action,
  children,
  className = '',
  padded = true,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section className={`card animate-rise ${padded ? 'p-5 sm:p-6' : ''} ${className}`}>
      {(title || action) && (
        <div className={`flex items-center justify-between gap-3 ${padded ? 'mb-4' : 'px-5 pt-5 sm:px-6 sm:pt-6'}`}>
          {title && <h2 className="font-display text-lg font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      <div className="grid grid-cols-1 gap-3">{children}</div>
    </section>
  );
}

/**
 * File pickers. w-full lets the browser's built-in "Choose files · No file chosen" control shrink
 * with the card instead of pushing a 360 px phone screen sideways.
 */
export const fileInputClass =
  'w-full min-w-0 rounded-xl border border-dashed border-line bg-canvas p-2 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-brand-100 file:px-4 file:py-2 file:font-semibold file:text-brand-700';

// min-w-0: inside a grid row (e.g. length, width, height) a field may shrink below the browser's
// default input width, so three fit side by side on a 360 px phone.
export const inputClass =
  'w-full min-w-0 rounded-xl border border-line bg-surface px-4 py-3 text-base text-ink outline-none transition placeholder:text-muted focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 aria-[invalid=true]:border-danger';

export function Field({
  label,
  hint,
  error,
  ...input
}: { label: string; hint?: string; error?: string | null } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="grid min-w-0 gap-1.5">
      <span className="text-sm font-semibold text-ink-2">{label}</span>
      <input {...input} aria-invalid={!!error} className={inputClass} />
      {error ? <span className="text-sm font-medium text-danger">{error}</span> : hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function TextArea({
  label,
  hint,
  error,
  ...input
}: { label: string; hint?: string; error?: string | null } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className="grid min-w-0 gap-1.5">
      <span className="text-sm font-semibold text-ink-2">{label}</span>
      <textarea rows={3} {...input} aria-invalid={!!error} className={inputClass} />
      {error ? <span className="text-sm font-medium text-danger">{error}</span> : hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function SelectField({
  label,
  hint,
  children,
  ...select
}: { label: string; hint?: string; children: ReactNode } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label className="grid min-w-0 gap-1.5">
      <span className="text-sm font-semibold text-ink-2">{label}</span>
      <select {...select} className={`${inputClass} appearance-none bg-[length:1rem] pr-10`}>
        {children}
      </select>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

/** A row of choice buttons (single or multiple). */
export function Chips({
  label,
  options,
  value,
  onChange,
  multiple = false,
  error,
}: {
  label?: string;
  options: { value: string; label: string }[];
  value: string[];
  onChange: (next: string[]) => void;
  multiple?: boolean;
  error?: string | null;
}) {
  return (
    <fieldset className="grid gap-2">
      {label && <legend className="mb-1 text-sm font-semibold text-ink-2">{label}</legend>}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const selected = value.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(multiple ? (selected ? value.filter((v) => v !== o.value) : [...value, o.value]) : selected ? [] : [o.value])}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition active:scale-95 ${
                selected ? 'bg-primary text-white shadow-[0_6px_14px_-6px_rgb(var(--glow)/0.7)]' : 'border border-line bg-surface text-ink-2 hover:border-brand-500 hover:text-brand-600'
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
      {error && <span className="text-sm font-medium text-danger">{error}</span>}
    </fieldset>
  );
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'sun';
const variantClass: Record<Variant, string> = {
  primary: 'bg-primary text-white shadow-[0_8px_20px_-10px_rgb(var(--glow)/0.8)] hover:bg-primary-hover',
  secondary: 'border border-line bg-surface text-ink hover:border-brand-500 hover:text-brand-600',
  ghost: 'border border-line bg-surface text-ink hover:border-brand-500 hover:text-brand-600',
  danger: 'border border-danger/40 bg-danger-100 text-danger hover:border-danger',
  sun: 'bg-sun text-[#451a03] hover:brightness-105',
};

/** Button look for links (a link must not wrap a <button>). */
export const buttonClass = (variant: Variant = 'primary') =>
  `inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 font-display text-sm font-semibold transition active:scale-[0.97] ${variantClass[variant]}`;

export function Button({
  children,
  variant = 'primary',
  busy,
  ...rest
}: { variant?: Variant; busy?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || busy}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 font-display text-sm font-semibold transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 ${variantClass[variant]} ${rest.className ?? ''}`}
    >
      {busy ? <Spinner /> : children}
    </button>
  );
}

export function Spinner() {
  return <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />;
}

export function Notice({ tone, children }: { tone: 'error' | 'success' | 'info'; children: ReactNode }) {
  const style =
    tone === 'error'
      ? 'border-danger/40 bg-danger-100 text-danger'
      : tone === 'success'
        ? 'border-success/30 bg-success-100 text-success-ink'
        : 'border-line bg-surface text-ink-2';
  const icon: IconName = tone === 'error' ? 'x' : tone === 'success' ? 'checkCircle' : 'help';
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${style}`}>
      <Icon name={icon} size={18} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

export function Line({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4 border-t border-line pt-2.5 text-sm first:border-t-0 first:pt-0">
      <span className="text-muted">{label}</span>
      <span className={`text-right ${strong ? 'num font-semibold text-ink' : 'font-medium text-ink-2'}`}>{value}</span>
    </div>
  );
}

export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <div className="grid gap-3" aria-busy="true" aria-live="polite">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-16" />
      ))}
    </div>
  );
}

// ── Status colours (docs/DESIGN.md) ─────────────────────────────────────────

export type Tone = 'wait' | 'move' | 'done' | 'problem' | 'idle';
const WAIT = ['submitted', 'under_review', 'quoted', 'awaiting_payment', 'payment_review', 'delivery_review', 'pending', 'pending_review', 'pending_scan', 'sent'];
const MOVE = ['bidding_open', 'driver_selected', 'paid', 'advance_paid', 'collected', 'in_transit', 'open', 'active'];
const DONE = ['delivered', 'settled', 'approved', 'verified', 'ready', 'completed', 'accepted', 'selected'];
const PROBLEM = ['rejected', 'suspended', 'changes_requested', 'declined', 'cancelled', 'not_selected', 'expired'];

export function toneFor(status: string): Tone {
  if (WAIT.includes(status)) return 'wait';
  if (MOVE.includes(status)) return 'move';
  if (DONE.includes(status)) return 'done';
  if (PROBLEM.includes(status)) return 'problem';
  return 'idle';
}

// Waiting = amber, moving = blue, done = green, problem = red, not started = slate (docs/DESIGN.md).
const toneClass: Record<Tone, string> = {
  wait: 'bg-sun-100 text-sun-ink',
  move: 'bg-brand-50 text-brand-600',
  done: 'bg-success-100 text-success-ink',
  problem: 'bg-danger-100 text-danger',
  idle: 'bg-line/70 text-muted',
};
const dotClass: Record<Tone, string> = {
  wait: 'bg-sun',
  move: 'bg-brand-500',
  done: 'bg-success',
  problem: 'bg-danger',
  idle: 'bg-muted',
};

/** Status chip; pass the raw status for the colour and the translated label as children. */
export function StatusChip({ status, children, live }: { status: string; children: ReactNode; live?: boolean }) {
  const tone = toneFor(status);
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${toneClass[tone]}`}>
      <span className="relative flex h-2 w-2">
        {live && <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${dotClass[tone]}`} />}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${dotClass[tone]}`} />
      </span>
      {children}
    </span>
  );
}

// ── Dashboard pieces ────────────────────────────────────────────────────────

/** Counts up from 0 the first time it appears (instant with reduced motion). */
export function CountUp({ value, format = (n) => n.toLocaleString() }: { value: number; format?: (n: number) => string }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const start = from.current;
    if (reduce || start === value) {
      from.current = value;
      const id = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(id);
    }
    const began = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - began) / 800);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(start + (value - start) * eased));
      if (p < 1) frame = requestAnimationFrame(tick);
      else from.current = value;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{format(shown)}</>;
}

/** Trend pill: a real change against the previous period (never invented). */
export function Trend({ current, previous, suffix, format }: { current: number; previous: number; suffix: string; format?: (n: number) => string }) {
  if (previous === 0 && current === 0) return null;
  const up = current >= previous;
  const pct = previous === 0 ? null : Math.round(((current - previous) / previous) * 100);
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${up ? 'bg-brand-50 text-brand-600' : 'bg-danger-100 text-danger'}`}>
      <Icon name={up ? 'arrowUp' : 'arrowDown'} size={12} strokeWidth={2.5} />
      <span className="num">{pct === null ? `+${format ? format(current) : current}` : `${pct > 0 ? '+' : ''}${pct}%`}</span>
      <span className="hidden sm:inline">{suffix}</span>
    </span>
  );
}

export function StatCard({
  icon,
  label,
  value,
  format,
  trend,
  hint,
  href,
  tone = 'brand',
  delay = 0,
  className = '',
}: {
  icon: IconName;
  label: string;
  value: number | null;
  format?: (n: number) => string;
  trend?: ReactNode;
  hint?: ReactNode;
  href?: string;
  tone?: 'brand' | 'sun' | 'danger' | 'ink' | 'aqua' | 'success';
  delay?: number;
  className?: string;
}) {
  const chip = {
    brand: 'bg-brand-50 text-brand-600',
    sun: 'bg-sun-100 text-sun-ink',
    danger: 'bg-danger-100 text-danger',
    ink: 'bg-line/60 text-ink-2',
    aqua: 'bg-aqua-50 text-aqua-700',
    success: 'bg-success-100 text-success-ink',
  }[tone];
  // Label first, the number large, then the change against the previous period (real data only).
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="pt-0.5 text-sm font-medium leading-snug text-muted">{label}</p>
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${chip}`}>
          <Icon name={icon} size={20} />
        </span>
      </div>
      <p className="num mt-2 text-[1.9rem] font-bold leading-none tracking-tight text-ink">
        {value === null ? <span className="skeleton inline-block h-8 w-20 align-middle" /> : <CountUp value={value} format={format} />}
      </p>
      {(trend || hint) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          {trend}
          {hint}
        </div>
      )}
    </>
  );
  const cls = `card card-hover animate-rise relative block p-5 ${className}`;
  return href ? (
    <Link href={href} className={cls} style={{ animationDelay: `${delay}ms` }}>
      {body}
    </Link>
  ) : (
    <div className={cls} style={{ animationDelay: `${delay}ms` }}>
      {body}
    </div>
  );
}

/** Quick-action tile like the reference's Logistics/Courier tiles. */
export function IconTile({ icon, label, href, badge, delay = 0 }: { icon: IconName; label: string; href: string; badge?: number; delay?: number }) {
  return (
    <Link
      href={href}
      className="card card-hover animate-rise group flex min-w-0 flex-col items-center gap-2 px-1.5 py-3 text-center sm:gap-2.5 sm:px-3 sm:py-4"
      style={{ animationDelay: `${delay}ms` }}
    >
      <span className="relative grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-600 transition group-hover:scale-105 group-hover:bg-primary group-hover:text-white sm:h-14 sm:w-14">
        <Icon name={icon} size={26} />
        {!!badge && (
          <span className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-sun px-1.5 text-center text-xs font-bold text-[#451a03]">{badge > 9 ? '9+' : badge}</span>
        )}
      </span>
      <span className="max-w-full text-[11px] font-semibold leading-tight text-ink min-[400px]:text-xs sm:text-sm">{label}</span>
    </Link>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-surface/60 px-6 py-10 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-50 text-brand-600">
        <Icon name={icon} size={26} />
      </span>
      <p className="font-display font-semibold text-ink">{title}</p>
      {body && <p className="max-w-sm text-sm text-muted">{body}</p>}
      {action}
    </div>
  );
}

/** Vertical progress through steps (booking timeline). */
export function Stepper({ steps }: { steps: { label: string; detail?: ReactNode; state: 'done' | 'current' | 'todo' }[] }) {
  return (
    <ol className="relative grid gap-0">
      {steps.map((s, i) => (
        <li key={i} className="relative flex gap-3 pb-5 last:pb-0">
          {i < steps.length - 1 && (
            <span aria-hidden className={`absolute left-[11px] top-6 h-[calc(100%-1rem)] w-0.5 ${s.state === 'done' ? 'bg-brand-500' : 'bg-line'}`} />
          )}
          <span
            aria-hidden
            className={`relative z-10 mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full ${
              s.state === 'done' ? 'bg-primary text-white' : s.state === 'current' ? 'bg-sun text-[#451a03] ring-4 ring-sun/25' : 'border-2 border-line bg-surface'
            }`}
          >
            {s.state === 'done' && <Icon name="check" size={14} strokeWidth={3} />}
            {s.state === 'current' && <span className="h-2 w-2 rounded-full bg-[#451a03]" />}
          </span>
          <div className="min-w-0">
            <p className={`text-sm font-semibold ${s.state === 'todo' ? 'text-muted' : 'text-ink'}`}>{s.label}</p>
            {s.detail && <p className="text-xs text-muted">{s.detail}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition disabled:opacity-50 ${checked ? 'bg-primary' : 'bg-line'}`}
    >
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform duration-300 ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  );
}

/** Section heading inside a page, with an optional link. */
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 mt-8 flex items-end justify-between gap-3 first:mt-0">
      <h2 className="font-display text-lg font-semibold text-ink">{children}</h2>
      {action}
    </div>
  );
}

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '•';
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-full bg-hero font-display font-semibold text-white" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials}
    </span>
  );
}
