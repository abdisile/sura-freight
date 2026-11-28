import { Suspense } from 'react';

import { SignUpForm } from './SignUpForm';

// ?role=… comes from the landing page buttons and is only known per request.
export default function SignUpPage() {
  return (
    <Suspense fallback={<main className="min-h-screen flex-1" aria-busy="true" />}>
      <SignUpForm />
    </Suspense>
  );
}
