import { redirect } from 'next/navigation';

import { getLanguage } from '@/lib/i18n';

/** The staff sign-in moved to /[lang]/staff/sign-in; old links and bookmarks still arrive there. */
export default async function OldStaffSignInPage() {
  redirect(`/${await getLanguage()}/staff/sign-in`);
}
