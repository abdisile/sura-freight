'use client';

import type { ReactNode } from 'react';

// Small building blocks for the customer and driver website. Colours follow the device theme
// (cream/navy, or navy at night) through the --background/--foreground tokens.

export function Card({ title, children, className = '' }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl border border-line bg-foreground/[0.03] p-5 sm:p-6 ${className}`}>
      {title && <h2 className="mb-4 font-display text-lg font-bold">{title}</h2>}
      <div className="grid gap-3">{children}</div>
    </section>
  );
}

/**
 * File pickers. w-full lets the browser's built-in "Choose files · No file chosen" control shrink
 * with the card instead of pushing a 360 px phone screen sideways.
 */
export const fileInputClass =
  'w-full min-w-0 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-foreground/[0.08] file:px-4 file:py-2 file:font-semibold';

// min-w-0: inside a grid row (e.g. length, width, height) a field may shrink below the browser's
// default input width, so three fit side by side on a 360 px phone.
const inputClass =
  'w-full min-w-0 rounded-xl border border-line bg-background px-4 py-3 text-base outline-none transition-colors focus:border-coral aria-[invalid=true]:border-coral';

export function Field({
  label,
  hint,
  error,
  ...input
}: { label: string; hint?: string; error?: string | null } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="grid min-w-0 gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      <input {...input} aria-invalid={!!error} className={inputClass} />
      {error ? <span className="text-sm text-coral">{error}</span> : hint ? <span className="text-xs text-muted">{hint}</span> : null}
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
      <span className="text-sm font-semibold">{label}</span>
      <textarea rows={3} {...input} aria-invalid={!!error} className={inputClass} />
      {error ? <span className="text-sm text-coral">{error}</span> : hint ? <span className="text-xs text-muted">{hint}</span> : null}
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
      {label && <legend className="mb-1 text-sm font-semibold">{label}</legend>}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const selected = value.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(multiple ? (selected ? value.filter((v) => v !== o.value) : [...value, o.value]) : selected ? [] : [o.value])}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${selected ? 'bg-coral text-navy' : 'border border-line hover:bg-foreground/[0.06]'}`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
      {error && <span className="text-sm text-coral">{error}</span>}
    </fieldset>
  );
}

/** Button look for links (a link must not wrap a <button>). */
export const buttonClass = (variant: 'primary' | 'secondary' | 'ghost' = 'primary') =>
  `inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold transition ${
    variant === 'primary' ? 'bg-coral text-navy hover:brightness-105' : variant === 'secondary' ? 'bg-foreground text-background hover:opacity-90' : 'border border-line hover:bg-foreground/[0.06]'
  }`;

export function Button({
  children,
  variant = 'primary',
  busy,
  ...rest
}: { variant?: 'primary' | 'secondary' | 'ghost'; busy?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const style =
    variant === 'primary' ? 'bg-coral text-navy hover:brightness-105' : variant === 'secondary' ? 'bg-foreground text-background hover:opacity-90' : 'border border-line hover:bg-foreground/[0.06]';
  return (
    <button type="button" {...rest} disabled={rest.disabled || busy} className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold transition disabled:opacity-50 ${style} ${rest.className ?? ''}`}>
      {busy ? '…' : children}
    </button>
  );
}

export function Notice({ tone, children }: { tone: 'error' | 'success' | 'info'; children: ReactNode }) {
  const style = tone === 'error' ? 'border-coral/60 bg-coral/10' : tone === 'success' ? 'border-coral/40 bg-coral/5' : 'border-line bg-foreground/[0.04]';
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${style}`}>
      {children}
    </p>
  );
}

export function Line({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4 border-t border-line pt-2 text-sm first:border-t-0 first:pt-0">
      <span className="text-muted">{label}</span>
      <span className={`text-right ${strong ? 'font-bold' : 'font-medium'}`}>{value}</span>
    </div>
  );
}

export function Pill({ children, strong }: { children: ReactNode; strong?: boolean }) {
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${strong ? 'bg-coral text-navy' : 'bg-foreground/[0.08]'}`}>{children}</span>;
}

export function Loading() {
  return <p className="text-sm text-muted" aria-busy="true">…</p>;
}
