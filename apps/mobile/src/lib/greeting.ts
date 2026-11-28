/**
 * Greeting by the time of day in Ethiopia (Africa/Addis_Ababa, D-47), whatever the phone's own time
 * zone. Returns an i18n key under mobile.greeting ("…Plain" variants have no name).
 */
export function greetingKey(now: Date = new Date()): 'mobile.greeting.morning' | 'mobile.greeting.afternoon' | 'mobile.greeting.evening' {
  const hour = (now.getUTCHours() + 3) % 24;
  if (hour >= 5 && hour < 12) return 'mobile.greeting.morning';
  if (hour >= 12 && hour < 18) return 'mobile.greeting.afternoon';
  return 'mobile.greeting.evening';
}
