import { Suspense } from 'react';

import { ContentSkeleton } from '@/components/app/Dashboard';

import { JobDetail } from './JobDetail';

// The job id is only known per request: read inside Suspense (Cache Components).
export default function DriverJobPage() {
  return (
    <Suspense fallback={<ContentSkeleton />}>
      <JobDetail />
    </Suspense>
  );
}
