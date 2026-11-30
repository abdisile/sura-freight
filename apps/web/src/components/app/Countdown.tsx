'use client';

import { Icon } from '@/components/icons';
import { formatMoment } from '@/lib/format';
import { useT } from '@/lib/i18n-client';

const HOUR = 3_600_000;

/** Milliseconds left as hh:mm:ss (hours can pass 24 when staff set a longer deadline). */
export function hms(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}

/**
 * Time left to bid, ticking every second (`now` comes from the page's one shared clock, see
 * useNowEverySecond). Red under one hour. The ticking digits are hidden from screen readers, which
 * hear the closing time once instead of a number that changes every second.
 */
export function Countdown({ deadline, now, long = false }: { deadline: string; now: number; long?: boolean }) {
  const { lang, t } = useT();
  const left = new Date(deadline).getTime() - now;
  const urgent = now > 0 && left < HOUR;
  const digits = now > 0 ? hms(left) : '--:--:--';
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full font-semibold ${long ? 'px-3 py-1.5 text-sm' : 'px-2.5 py-1 text-xs'} ${
        urgent ? 'bg-danger-100 text-danger' : 'bg-sun-100 text-sun-ink'
      }`}
    >
      <Icon name="clock" size={long ? 15 : 13} />
      <span aria-hidden className="num tabular-nums">
        {long ? t('web.jobs.closesIn', { time: digits }) : digits}
      </span>
      <span className="sr-only">{t('web.jobs.closesAt', { time: formatMoment(deadline, lang) })}</span>
    </span>
  );
}
