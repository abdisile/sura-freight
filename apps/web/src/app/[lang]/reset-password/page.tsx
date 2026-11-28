import { Suspense } from 'react';

import { ResetPasswordForm } from './ResetPasswordForm';

// The one-time ?code=… is only known per request.
export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<main className="min-h-screen flex-1" aria-busy="true" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
