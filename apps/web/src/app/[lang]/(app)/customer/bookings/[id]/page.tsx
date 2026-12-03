import { Suspense } from 'react';

import { ContentSkeleton } from '@/components/app/Dashboard';

import { BookingDetail } from './BookingDetail';

// The booking id is only known per request: read inside Suspense (Cache Components).
export default function CustomerBookingPage() {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <BookingDetail />
    </Suspense>
  );
}
