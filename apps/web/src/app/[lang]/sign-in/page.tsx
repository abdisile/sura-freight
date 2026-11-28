import { Suspense } from 'react';

import { SignInForm } from './SignInForm';

// ?next=… is only known per request: read inside Suspense (Cache Components).
export default function SignInPage() {
  return (
    <Suspense fallback={<main className="min-h-screen flex-1" aria-busy="true" />}>
      <SignInForm />
    </Suspense>
  );
}
