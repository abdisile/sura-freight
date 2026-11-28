// Dates and times for the website, in the page language, in Ethiopian time (D-47: stored in UTC,
// shown in Africa/Addis_Ababa). Mirrors the app's formatDay / formatMoment.

export const localeFor = (lang: string) => (lang === 'am' ? 'am-ET' : lang === 'om' ? 'om-ET' : 'en-GB');

/** "16 Nov 2026" for a YYYY-MM-DD date (or the date part of a timestamp). */
export function formatDay(iso: string, lang: string): string {
  return new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "16 Nov 2026, 14:05" for a timestamp. */
export function formatMoment(iso: string, lang: string): string {
  return new Date(iso).toLocaleString(localeFor(lang), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Addis_Ababa',
  });
}
