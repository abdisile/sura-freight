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

/** "28 Nov 2026, 12:05" for a moment in time, in Ethiopian time. */
export function formatMoment(iso: string, lang: string): string {
  const date = new Date(iso);
  return safely(
    () =>
      date.toLocaleString(localeFor(lang), {
        ...COMMON,
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Africa/Addis_Ababa',
      }),
    () => date.toISOString().slice(0, 16).replace('T', ' '),
  );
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
