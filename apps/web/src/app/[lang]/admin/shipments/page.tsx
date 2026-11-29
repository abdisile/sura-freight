import { Suspense } from 'react';

import { ShipmentQueue } from './ShipmentQueue';

// The status filter comes from the address (?status=…), which is only known per request.
export default function AdminShipmentsPage() {
  return (
    <Suspense fallback={<main className="min-h-screen flex-1 bg-wash" aria-busy="true" />}>
      <ShipmentQueue />
    </Suspense>
  );
}
