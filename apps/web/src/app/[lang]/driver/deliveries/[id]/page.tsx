import { Suspense } from 'react';

import { AssignmentDetail } from './AssignmentDetail';

// The assignment id is only known per request: read inside Suspense (Cache Components).
export default function DriverAssignmentPage() {
  return (
    <Suspense fallback={<main className="min-h-screen flex-1" aria-busy="true" />}>
      <AssignmentDetail />
    </Suspense>
  );
}
