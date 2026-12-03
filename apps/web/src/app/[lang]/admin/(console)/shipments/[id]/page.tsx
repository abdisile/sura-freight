import { Suspense } from 'react';

import { ContentSkeleton } from '@/components/app/Dashboard';

import { ShipmentReview } from './ShipmentReview';

// The shipment id is only known per request: the review reads it inside Suspense (Cache Components).
export default function AdminShipmentReviewPage() {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <ShipmentReview />
    </Suspense>
  );
}
