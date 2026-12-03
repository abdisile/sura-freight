import { Suspense } from 'react';

import { ContentSkeleton } from '@/components/app/Dashboard';

import { AssignmentDetail } from './AssignmentDetail';

// The assignment id is only known per request: read inside Suspense (Cache Components).
export default function DriverAssignmentPage() {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <AssignmentDetail />
    </Suspense>
  );
}
