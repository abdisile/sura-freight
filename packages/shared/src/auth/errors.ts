/**
 * Maps Supabase Auth errors to i18n keys (namespace `errors.*`), so people see a short message
 * in their own language instead of a technical one.
 *
 * Messages deliberately do not say whether an email or phone number is registered: that would
 * let anyone check who uses the service.
 */
export function authErrorKey(error: { code?: string; status?: number; message?: string } | null | undefined): string {
  if (!error) return 'errors.unknown';
  switch (error.code) {
    case 'invalid_credentials':
      return 'errors.invalidCredentials';
    case 'email_not_confirmed':
      return 'errors.emailNotConfirmed';
    case 'weak_password':
      return 'errors.passwordTooShort';
    case 'email_address_invalid':
      return 'errors.emailInvalid';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'errors.tooManyAttempts';
    case 'signup_disabled':
      return 'errors.signUpClosed';
    case 'email_address_not_authorized':
      // Supabase's built-in test mailer only delivers to the project's own team addresses.
      return 'errors.emailNotAuthorized';
    case 'same_password':
      return 'errors.samePassword';
    case 'user_already_exists':
    case 'email_exists':
    case 'phone_exists':
      return 'errors.accountNotCreated';
  }
  // A duplicate phone number fails inside the database while the profile is created, which
  // Supabase reports as a generic "Database error saving/creating new user".
  if (error.status === 500 && /(saving|creating) new user/i.test(error.message ?? '')) return 'errors.accountNotCreated';
  if (error.status === 0 || /network|fetch/i.test(error.message ?? '')) return 'errors.network';
  return 'errors.unknown';
}
