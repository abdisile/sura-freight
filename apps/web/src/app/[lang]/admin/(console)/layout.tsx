import type { ReactNode } from 'react';

import { AdminFrame } from '@/components/admin/AdminFrame';

/**
 * The staff console: one frame (menu, top bar, notifications) for every staff page, kept mounted
 * while staff move between pages, so only the page inside changes. The sign-in steps (/admin/verify,
 * /admin/setup-mfa) live outside this group. The frame never waits on the address, so the page
 * below it always renders (with its own skeleton until its data arrives).
 */
export default function ConsoleLayout({ children }: { children: ReactNode }) {
  return <AdminFrame>{children}</AdminFrame>;
}
