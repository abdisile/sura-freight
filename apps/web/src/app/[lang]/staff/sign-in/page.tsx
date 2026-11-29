import type { Metadata } from 'next';

import { getT } from '@/lib/i18n';

import { StaffSignInForm } from './StaffSignInForm';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  // Never listed by search engines, whatever the rest of the site does later.
  return { title: t('admin.signInTitle'), robots: { index: false, follow: false } };
}

export default function StaffSignInPage() {
  return <StaffSignInForm />;
}
