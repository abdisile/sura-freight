'use client';

import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';

import { Icon, type IconName } from '@/components/icons';

/**
 * "How it works" for customers or for drivers: a two-part switch (tabs) over two step lists that
 * are rendered on the server. Showing a list restarts its CSS entrance and its step-by-step cycle
 * (landing.css, .l-steps), so switching always plays the journey from the first step.
 */
export function HowItWorks({ label, tabs, panels }: { label: string; tabs: { key: string; label: string; icon: IconName }[]; panels: ReactNode[] }) {
  const id = useId();
  const [active, setActive] = useState(0);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const to = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (active + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
    setActive(to);
    document.getElementById(`${id}-tab-${to}`)?.focus();
  };

  return (
    <div>
      <div className="flex justify-center">
        <div role="tablist" aria-label={label} className="l-seg relative grid grid-cols-2 rounded-full border border-line bg-surface p-1">
          <span aria-hidden className="l-seg-thumb" style={{ transform: `translateX(${active * 100}%)` }} />
          {tabs.map((tab, i) => (
            <button
              key={tab.key}
              id={`${id}-tab-${i}`}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-controls={`${id}-panel-${i}`}
              tabIndex={i === active ? 0 : -1}
              onClick={() => setActive(i)}
              onKeyDown={onKeyDown}
              className="l-seg-btn relative z-10 flex items-center justify-center gap-2 rounded-full px-4 py-2.5 font-display text-sm font-semibold sm:px-6"
            >
              <Icon name={tab.icon} size={17} />
              {tab.label}
            </button>
          ))}
        </div>
      </div>
      {panels.map((panel, i) => (
        <div key={i} role="tabpanel" id={`${id}-panel-${i}`} aria-labelledby={`${id}-tab-${i}`} hidden={i !== active} className="mt-12 sm:mt-14">
          {panel}
        </div>
      ))}
    </div>
  );
}
