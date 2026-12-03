import { Suspense } from 'react';

import { ContentSkeleton } from '@/components/app/Dashboard';

import { DriverList } from './DriverList';

// The filter comes from the address (?filter=…), which is only known per request.
export default function AdminDriversPage() {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <DriverList />
    </Suspense>
  );
}
