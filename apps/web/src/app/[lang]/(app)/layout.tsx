import type { ReactNode } from 'react';

import { UserFrame } from '@/components/app/UserFrame';

/**
 * The customer and driver area: one frame (menu, top bar, bell) for every signed-in page, kept
 * mounted while people move between pages, so only the page inside changes. The group does not
 * change any address (/customer, /driver, /notifications, /account, /support).
 */
export default function SignedInLayout({ children }: { children: ReactNode }) {
  return <UserFrame>{children}</UserFrame>;
}
