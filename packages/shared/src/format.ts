// Dates and times for every screen (D-47): stored in UTC, shown in Ethiopian time
// (Africa/Addis_Ababa), Gregorian calendar, Western digits, month names in the page language.

const LOCALES: Record<string, string> = { en: 'en-GB', om: 'om-ET', am: 'am-ET' };

export const localeFor = (lang: string): string => LOCALES[lang] ?? 'en-GB';

const COMMON = { calendar: 'gregory', numberingSystem: 'latn' } as const;

/** Some phone JavaScript engines lack a time zone or calendar option: fall back rather than crash. */
function safely(primary: () => string, fallback: () => string): string {
  try {
    return primary();
  } catch {
    return fallback();
  }
}

/**
 * "28 Nov 2026" for a calendar date (YYYY-MM-DD, or the date part of a timestamp). A date has no
 * time zone: it is shown as written, so nobody in another time zone sees the day before or after.
 */
export function formatDay(iso: string, lang: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const date = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1, 12));
  return safely(
    () => date.toLocaleDateString(localeFor(lang), { ...COMMON, day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }),
    () => iso.slice(0, 10),
  );
}

/**
 * "28 Nov 2026, 2:05 pm" for a moment in time, in Ethiopian time, on a 12-hour clock with am/pm
 * (your request, 2026-12-03). The narrow space some engines put before am/pm becomes a normal one.
 */
export function formatMoment(iso: string, lang: string): string {
  const date = new Date(iso);
  return safely(
    () =>
      date
        .toLocaleString(localeFor(lang), {
          ...COMMON,
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Africa/Addis_Ababa',
        })
        .replace(/[  ]/g, ' '),
    () => date.toISOString().slice(0, 16).replace('T', ' '),
  );
}

/**
 * How long ago something happened, in parts for a sentence: minutes under an hour, then hours and
 * minutes, then days and hours (e.g. 312 minutes → 5 h 12 min).
 */
export function elapsedSince(iso: string, now: number): { days: number; hours: number; minutes: number } {
  const total = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  return { days: Math.floor(total / 1440), hours: Math.floor((total % 1440) / 60), minutes: total % 60 };
}

/** "19 ኅዳር 2019" — the same day in the Ethiopian calendar (optional second line, D-47). */
export function formatEthiopianDay(iso: string, lang: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const date = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1, 12));
  return safely(
    () => date.toLocaleDateString(`${localeFor(lang)}-u-ca-ethiopic`, { day: 'numeric', month: 'long', year: 'numeric', numberingSystem: 'latn', timeZone: 'UTC' }),
    () => '',
  );
}
