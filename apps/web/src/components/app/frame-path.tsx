'use client';

import { usePathname } from 'next/navigation';
import { Suspense, useLayoutEffect, useState, type ReactNode } from 'react';

/**
 * The current address for the dashboard frames (highlighted menu item, breadcrumb, language menu),
 * without ever making the frame wait: usePathname() waits on detail pages while they are
 * prerendered (their id is only known per request), so it lives in a small reporter inside its own
 * Suspense boundary. The frame renders at once with an empty path, and the reporter fills it in
 * before the browser paints (layout effect). Render the returned element anywhere in the frame.
 */
export function useFramePath(): [string, ReactNode] {
  const [path, setPath] = useState('');
  return [
    path,
    <Suspense key="frame-path" fallback={null}>
      <PathReporter onChange={setPath} />
    </Suspense>,
  ];
}

function PathReporter({ onChange }: { onChange: (path: string) => void }) {
  const pathname = usePathname();
  useLayoutEffect(() => onChange(pathname), [pathname, onChange]);
  return null;
}
