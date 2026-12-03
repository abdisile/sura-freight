import { Suspense, type ReactNode } from 'react';

import { AdminFrame } from '@/components/admin/AdminFrame';
import { FrameLoading } from '@/components/app/Dashboard';

/**
 * The staff console: one frame (menu, top bar, notifications) for every staff page, kept mounted
 * while staff move between pages, so only the page inside changes. The sign-in steps (/admin/verify,
 * /admin/setup-mfa) live outside this group and have their own layout.
 */
export default function ConsoleLayout({ children }: { children: ReactNode }) {
  return (
    // The frame reads the address (usePathname), which detail pages only know per request.
    <Suspense fallback={<FrameLoading />}>
      <AdminFrame>{children}</AdminFrame>
    </Suspense>
  );
}
