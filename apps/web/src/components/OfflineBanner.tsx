'use client';

import { createTranslator, type Language } from '@freight/shared';
import { useEffect, useMemo, useState } from 'react';

import { useOnline } from '@/lib/online';

/**
 * Poor connectivity (M7.6): says so while the browser is offline, and briefly "Back online" when the
 * connection returns. Live pages catch up by themselves on reconnect (useLiveRefresh).
 */
export function OfflineBanner({ lang }: { lang: Language }) {
  const t = useMemo(() => createTranslator(lang), [lang]);
  const online = useOnline();
  const [back, setBack] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onOnline = () => {
      setBack(true);
      clearTimeout(timer);
      timer = setTimeout(() => setBack(false), 4000);
    };
    window.addEventListener('online', onOnline);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const show = !online || back;
  // The banner never takes clicks, and while it shows the page gets extra room at the bottom so the
  // last button (often Send) can be scrolled above it.
  return (
    <>
      {show && <div aria-hidden className="h-28 shrink-0" />}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
        {show && (
          <div className="max-w-md rounded-2xl border border-white/15 bg-navy px-4 py-3 text-sm text-white shadow-lg">
            {online ? (
              <p className="font-semibold">{t('offline.back')}</p>
            ) : (
              <>
                <p className="font-semibold">{t('offline.title')}</p>
                <p className="mt-0.5 text-white/80">{t('offline.body')}</p>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}
