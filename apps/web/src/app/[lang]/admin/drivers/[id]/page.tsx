import { Suspense } from 'react';

import { DriverReview } from './DriverReview';

// The driver id is only known per request: the review reads it inside Suspense (Cache Components).
export default function AdminDriverReviewPage() {
  return (
    <Suspense fallback={<main className="min-h-screen flex-1 bg-wash" aria-busy="true" />}>
      <DriverReview />
    </Suspense>
  );
}
