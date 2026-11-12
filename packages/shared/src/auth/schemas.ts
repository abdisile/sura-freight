import { z } from 'zod';

import { LANGUAGES } from '../i18n';
import { normalizeEthiopianPhone } from './phone';

/**
 * Form validation shared by the app and the website. Error messages are i18n keys
 * (namespace `errors.*`), translated where they are shown.
 * The server repeats every rule that matters (password length in Auth, phone format and
 * uniqueness in the database), so these checks are for usability, not security.
 */

export const PASSWORD_MIN_LENGTH = 8; // matches supabase/config.toml and the self-hosted overlay
export const PASSWORD_MAX_LENGTH = 72; // bcrypt limit used by Supabase Auth

const email = z.string().trim().toLowerCase().min(1, 'errors.required').email('errors.emailInvalid');

const password = z
  .string()
  .min(1, 'errors.required')
  .min(PASSWORD_MIN_LENGTH, 'errors.passwordTooShort')
  .max(PASSWORD_MAX_LENGTH, 'errors.passwordTooLong');

const phone = z
  .string()
  .trim()
  .min(1, 'errors.required')
  .transform((value, ctx) => {
    const normalized = normalizeEthiopianPhone(value);
    if (!normalized) {
      ctx.addIssue({ code: 'custom', message: 'errors.phoneInvalid' });
      return z.NEVER;
    }
    return normalized;
  });

export const signUpSchema = z
  .object({
    // Only customers and drivers can sign up. Admins are created by script (CLAUDE.md).
    role: z.enum(['customer', 'driver'], { message: 'errors.roleRequired' }),
    fullName: z.string().trim().min(2, 'errors.nameTooShort').max(200, 'errors.nameTooLong'),
    email,
    phone,
    password,
    confirmPassword: z.string().min(1, 'errors.required'),
    language: z.enum(LANGUAGES),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'errors.passwordsDoNotMatch',
  });

export const signInWithEmailSchema = z.object({
  email,
  password: z.string().min(1, 'errors.required'),
});

export const signInWithPhoneSchema = z.object({
  phone,
  password: z.string().min(1, 'errors.required'),
});

export const resetRequestSchema = z.object({ email });

export const newPasswordSchema = z
  .object({ password, confirmPassword: z.string().min(1, 'errors.required') })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'errors.passwordsDoNotMatch',
  });

export type SignUpInput = z.input<typeof signUpSchema>;
export type SignUpData = z.output<typeof signUpSchema>;

/** Flattens a zod error into `{ field: i18nKey }`, first message per field. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    result[key] ??= issue.message;
  }
  return result;
}
