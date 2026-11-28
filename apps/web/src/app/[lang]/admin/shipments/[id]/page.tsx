import { Suspense } from 'react';

import { ShipmentReview } from './ShipmentReview';

// The shipment id is only known per request: the review reads it inside Suspense (Cache Components).
export default function AdminShipmentReviewPage() {
  return (
    <Suspense fallback={<main className="theme-night min-h-screen flex-1" aria-busy="true" />}>
      <ShipmentReview />
    </Suspense>
  );
}
