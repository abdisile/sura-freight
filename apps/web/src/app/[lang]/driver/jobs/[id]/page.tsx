import { Suspense } from 'react';

import { JobDetail } from './JobDetail';

// The job id is only known per request: read inside Suspense (Cache Components).
export default function DriverJobPage() {
  return (
    <Suspense fallback={<main className="min-h-screen flex-1" aria-busy="true" />}>
      <JobDetail />
    </Suspense>
  );
}
