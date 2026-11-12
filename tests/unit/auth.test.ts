import { describe, expect, it } from 'vitest';

import { authErrorKey } from '../../packages/shared/src/auth/errors';
import { formatEthiopianPhone, normalizeEthiopianPhone } from '../../packages/shared/src/auth/phone';
import { fieldErrors, newPasswordSchema, signInWithEmailSchema, signUpSchema } from '../../packages/shared/src/auth/schemas';

describe('Ethiopian phone numbers', () => {
  it.each([
    ['0911 23 45 67', '+251911234567'],
    ['911234567', '+251911234567'],
    ['251711234567', '+251711234567'],
    ['+251-911-234-567', '+251911234567'],
    ['00251911234567', '+251911234567'],
    ['(091) 123-4567', '+251911234567'],
  ])('normalises %s', (input, expected) => {
    expect(normalizeEthiopianPhone(input)).toBe(expected);
  });

  it.each(['0811234567', '+44 7700 900123', '12345', '', '+2519112345678'])('rejects %s', (input) => {
    expect(normalizeEthiopianPhone(input)).toBeNull();
  });

  it('formats for display', () => {
    expect(formatEthiopianPhone('+251911234567')).toBe('+251 91 123 4567');
  });
});

describe('sign-up validation', () => {
  const valid = {
    role: 'driver',
    fullName: 'Fake Driver',
    email: '  Fake.Driver@Example.test ',
    phone: '0911 23 45 67',
    password: 'long-enough-1',
    confirmPassword: 'long-enough-1',
    language: 'am',
  };

  it('accepts a valid form and normalises email and phone', () => {
    const result = signUpSchema.safeParse(valid);
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({ email: 'fake.driver@example.test', phone: '+251911234567', role: 'driver' });
  });

  it('never lets anyone sign up as admin', () => {
    const result = signUpSchema.safeParse({ ...valid, role: 'admin' });
    expect(result.success).toBe(false);
    expect(fieldErrors(result.error!)).toMatchObject({ role: 'errors.roleRequired' });
  });

  it('reports each problem as a translation key on its field', () => {
    const result = signUpSchema.safeParse({ ...valid, email: 'nope', phone: '12', password: 'short', confirmPassword: 'other' });
    expect(fieldErrors(result.error!)).toMatchObject({
      email: 'errors.emailInvalid',
      phone: 'errors.phoneInvalid',
      password: 'errors.passwordTooShort',
    });
  });

  it('requires matching passwords', () => {
    const result = signUpSchema.safeParse({ ...valid, confirmPassword: 'long-enough-2' });
    expect(fieldErrors(result.error!)).toEqual({ confirmPassword: 'errors.passwordsDoNotMatch' });
  });

  it('requires the 8-character minimum the server enforces', () => {
    expect(newPasswordSchema.safeParse({ password: '1234567', confirmPassword: '1234567' }).success).toBe(false);
    expect(newPasswordSchema.safeParse({ password: '12345678', confirmPassword: '12345678' }).success).toBe(true);
  });

  it('sign-in only needs an email and a password', () => {
    expect(signInWithEmailSchema.safeParse({ email: 'a@b.test', password: 'x' }).success).toBe(true);
    expect(fieldErrors(signInWithEmailSchema.safeParse({ email: '', password: '' }).error!)).toEqual({
      email: 'errors.required',
      password: 'errors.required',
    });
  });
});

describe('auth error messages', () => {
  it.each([
    [{ code: 'invalid_credentials' }, 'errors.invalidCredentials'],
    [{ code: 'email_not_confirmed' }, 'errors.emailNotConfirmed'],
    [{ code: 'over_email_send_rate_limit' }, 'errors.tooManyAttempts'],
    [{ code: 'email_address_not_authorized' }, 'errors.emailNotAuthorized'],
    [{ code: 'user_already_exists' }, 'errors.accountNotCreated'],
    // What Supabase returns when the database refuses a duplicate phone number:
    [{ status: 500, message: 'Database error saving new user' }, 'errors.accountNotCreated'],
    [{ status: 500, message: 'Database error creating new user' }, 'errors.accountNotCreated'],
    [{ status: 0, message: 'Failed to fetch' }, 'errors.network'],
    [{ code: 'something_new' }, 'errors.unknown'],
  ])('%o -> %s', (error, key) => {
    expect(authErrorKey(error)).toBe(key);
  });
});
