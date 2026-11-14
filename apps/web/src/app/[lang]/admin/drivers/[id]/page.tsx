import { Suspense } from 'react';

import { DriverReview } from './DriverReview';

// The driver id is only known per request: the review reads it inside Suspense (Cache Components).
export default function AdminDriverReviewPage() {
  return (
    <Suspense fallback={<main className="theme-night min-h-screen flex-1" aria-busy="true" />}>
      <DriverReview />
    </Suspense>
  );
}
