import { Suspense } from 'react';

import { ShipmentReview } from './ShipmentReview';

// The shipment id is only known per request: the review reads it inside Suspense (Cache Components).
export default function AdminShipmentReviewPage() {
  return (
    <Suspense fallback={<main className="min-h-screen flex-1 bg-wash" aria-busy="true" />}>
      <ShipmentReview />
    </Suspense>
  );
}
