import { Suspense } from 'react';

import { BookingDetail } from './BookingDetail';

// The booking id is only known per request: read inside Suspense (Cache Components).
export default function CustomerBookingPage() {
  return (
    <Suspense fallback={<main className="min-h-screen flex-1" aria-busy="true" />}>
      <BookingDetail />
    </Suspense>
  );
}
