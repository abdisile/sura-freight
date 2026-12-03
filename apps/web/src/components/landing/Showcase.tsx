'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { Icon, type IconName } from '@/components/icons';

export type ShowcaseSlide = { key: string; title: string; body: string; icon: IconName; screen: ReactNode };

const SLIDE_MS = 6000;

/**
 * The app section: four real screenshots in one phone, and a list of what each shows. The list is a
 * set of tabs; the current one fills a thin bar while it is shown, and at the end of the bar the
 * next one takes over (the bar's own CSS animation drives the timing, so pausing it pauses
 * everything). It pauses while the phone is hovered, while a tab has keyboard focus, off screen and
 * with the pause button, and never starts with reduced motion. One grid with named areas puts the
 * heading, the phone and the list in reading order on phones and side by side on wide screens. Screens cross-fade (opacity and transform only); the four icon tiles
 * around the phone light up with the current screen. Only the current screen and the next one are
 * rendered (each loads once, then stays), so a phone downloads two screenshots up front, not four.
 */
export function Showcase({
  head,
  slides,
  note,
  labels,
}: {
  head: ReactNode;
  slides: ShowcaseSlide[];
  note: string;
  labels: { tabs: string; pause: string; play: string };
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const [stopped, setStopped] = useState(false); // the pause button
  const [held, setHeld] = useState(false); // hover or keyboard focus inside
  const [visible, setVisible] = useState(false);
  const [motion, setMotion] = useState(false); // false until we know reduced motion is off
  const [loaded, setLoaded] = useState<ReadonlySet<number>>(() => new Set([0, 1]));

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setMotion(!query.matches);
    update();
    query.addEventListener('change', update);
    const el = root.current;
    if (!el || !('IntersectionObserver' in window)) return () => query.removeEventListener('change', update);
    const io = new IntersectionObserver(([entry]) => setVisible(!!entry?.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => {
      io.disconnect();
      query.removeEventListener('change', update);
    };
  }, []);

  // Keep every screen shown so far, plus the one after the current screen, ready in the phone.
  const upNext = (active + 1) % slides.length;
  if (!loaded.has(active) || !loaded.has(upNext)) setLoaded(new Set([...loaded, active, upNext]));

  const auto = motion && !stopped;
  const running = auto && visible && !held;
  const next = () => setActive((i) => (i + 1) % slides.length);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const last = slides.length - 1;
    const to =
      event.key === 'ArrowDown' || event.key === 'ArrowRight' ? (i === last ? 0 : i + 1)
      : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? (i === 0 ? last : i - 1)
      : event.key === 'Home' ? 0
      : event.key === 'End' ? last
      : -1;
    if (to < 0) return;
    event.preventDefault();
    setActive(to);
    tabs.current[to]?.focus();
  };

  return (
    <div ref={root} className="l-showcase grid gap-x-16">
      <div className="[grid-area:head]">{head}</div>
      <div className="mt-10 [grid-area:tabs]">
        <div
          role="tablist"
          aria-label={labels.tabs}
          aria-orientation="vertical"
          className="grid gap-2"
          onFocus={(e) => e.target.matches(':focus-visible') && setHeld(true)}
          onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setHeld(false)}
        >
          {slides.map((slide, i) => {
            const selected = i === active;
            return (
              <button
                key={slide.key}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`${id}-tab-${i}`}
                aria-selected={selected}
                aria-controls={`${id}-panel`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActive(i)}
                onKeyDown={(e) => onKeyDown(e, i)}
                data-active={selected || undefined}
                className="l-tab group relative flex w-full items-start gap-4 overflow-hidden rounded-2xl border p-4 text-left sm:p-5"
              >
                <span className="l-tab-icon grid h-10 w-10 shrink-0 place-items-center rounded-xl">
                  <Icon name={slide.icon} size={19} />
                </span>
                <span className="min-w-0">
                  <span className="block font-display text-[16.5px] font-semibold leading-snug text-ink">{slide.title}</span>
                  <span className="mt-1 block text-[14.5px] leading-relaxed text-muted">{slide.body}</span>
                </span>
                <span aria-hidden className="l-tab-track">
                  {selected && (
                    <span
                      key={`${active}-${auto}`}
                      className="l-tab-fill"
                      data-auto={auto || undefined}
                      style={{ animationDuration: `${SLIDE_MS}ms`, animationPlayState: running ? 'running' : 'paused' }}
                      onAnimationEnd={() => auto && next()}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-10 self-center [grid-area:stage] lg:mt-0">
        <div
          className="l-stage relative mx-auto w-full max-w-[34rem] overflow-hidden rounded-[2rem] border border-line bg-wash"
          onPointerEnter={(e) => e.pointerType === 'mouse' && setHeld(true)}
          onPointerLeave={() => setHeld(false)}
        >
          <span aria-hidden className="l-ring l-ring-1" />
          <span aria-hidden className="l-ring l-ring-2" />
          <span aria-hidden className="l-ring l-ring-3" />

          {slides.map((slide, i) => (
            <span key={slide.key} aria-hidden className={`l-orbit l-orbit-${i}`} data-active={i === active || undefined}>
              <span className="l-orbit-tile">
                <Icon name={slide.icon} size={20} />
              </span>
            </span>
          ))}

          <div
            role="tabpanel"
            id={`${id}-panel`}
            aria-labelledby={`${id}-tab-${active}`}
            className="l-device relative mx-auto"
          >
            <span aria-hidden className="l-device-island" />
            <div className="l-device-screen">
              {slides.map((slide, i) => (
                <div key={slide.key} className="l-screen" data-active={i === active || undefined} aria-hidden={i !== active || undefined}>
                  {loaded.has(i) && slide.screen}
                </div>
              ))}
            </div>
          </div>

          {motion && (
            <button
              type="button"
              onClick={() => setStopped((s) => !s)}
              aria-label={stopped ? labels.play : labels.pause}
              className="absolute bottom-3.5 right-3.5 z-10 grid h-9 w-9 place-items-center rounded-full border border-line bg-surface text-ink-2 shadow-soft transition-colors hover:text-ink"
            >
              <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden fill="currentColor">
                {stopped ? <path d="M8 5.5v13l10.5-6.5z" /> : <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />}
              </svg>
            </button>
          )}
        </div>
        <p className="mt-4 text-center text-xs text-muted">{note}</p>
      </div>
    </div>
  );
}
