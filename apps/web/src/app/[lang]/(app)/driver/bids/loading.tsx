import { ContentSkeleton } from '@/components/app/Dashboard';

/** Shown in the content area only, while this page is on its way; the menu and top bar stay. */
export default function Loading() {
  return <ContentSkeleton />;
}
