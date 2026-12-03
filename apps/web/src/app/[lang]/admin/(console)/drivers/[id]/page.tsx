import { Suspense } from 'react';

import { ContentSkeleton } from '@/components/app/Dashboard';

import { DriverReview } from './DriverReview';

// The driver id is only known per request: the review reads it inside Suspense (Cache Components).
export default function AdminDriverReviewPage() {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <DriverReview />
    </Suspense>
  );
}
