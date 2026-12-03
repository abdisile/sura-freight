import { Suspense } from 'react';

import { ContentSkeleton } from '@/components/app/Dashboard';

import { ShipmentQueue } from './ShipmentQueue';

// The status filter comes from the address (?status=…), which is only known per request.
export default function AdminShipmentsPage() {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <ShipmentQueue />
    </Suspense>
  );
}
