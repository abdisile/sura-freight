/**
 * Ethiopian mobile numbers (DECISIONS D-05): stored in E.164 form, e.g. +251911234567.
 * Mobile numbers start with 9 (Ethio Telecom) or 7 (Safaricom Ethiopia) after the country code.
 * The database enforces E.164 format and uniqueness; this is the friendly front door.
 */
const E164_ET_MOBILE = /^\+251[79]\d{8}$/;

/**
 * Turns what people actually type into E.164, or returns null if it is not an Ethiopian mobile
 * number. Accepts e.g. "0911 23 45 67", "911234567", "251911234567", "+251-911-234-567".
 */
export function normalizeEthiopianPhone(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, '');
  let national: string;
  if (/^\+251\d+$/.test(digits)) national = digits.slice(4);
  else if (/^00251\d+$/.test(digits)) national = digits.slice(5);
  else if (/^251\d{9}$/.test(digits)) national = digits.slice(3);
  else if (/^0\d{9}$/.test(digits)) national = digits.slice(1);
  else if (/^\d{9}$/.test(digits)) national = digits;
  else return null;
  const e164 = `+251${national}`;
  return E164_ET_MOBILE.test(e164) ? e164 : null;
}

/** "+251911234567" -> "+251 91 123 4567" for display. */
export function formatEthiopianPhone(e164: string): string {
  const match = /^\+251(\d{2})(\d{3})(\d{4})$/.exec(e164);
  return match ? `+251 ${match[1]} ${match[2]} ${match[3]}` : e164;
}
