import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isLanguage, pickLanguage } from '@freight/shared';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from '@/lib/supabase/env';

const LANGUAGE_COOKIE = 'lang';

/** Chooses a language from the `lang` cookie, then the browser's Accept-Language header. */
function preferredLanguage(request: NextRequest) {
  const fromCookie = request.cookies.get(LANGUAGE_COOKIE)?.value;
  const fromHeader = (request.headers.get('accept-language') ?? '')
    .split(',')
    .map((part) => part.split(';')[0]?.trim());
  return pickLanguage([fromCookie, ...fromHeader]);
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const firstSegment = pathname.split('/')[1];

  // 1. Every page lives under /en, /om or /am.
  if (!isLanguage(firstSegment)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${preferredLanguage(request)}${pathname === '/' ? '' : pathname}`;
    return NextResponse.redirect(url);
  }

  let response = NextResponse.next({ request });
  response.cookies.set(LANGUAGE_COOKIE, firstSegment, { path: '/', sameSite: 'lax', maxAge: 60 * 60 * 24 * 365 });

  // 2. Refresh the Supabase session cookie once per navigation (@supabase/ssr pattern).
  //    This is only session upkeep. Access rules are enforced by RLS in the database,
  //    and role-based redirects (M3) are for usability only.
  if (supabaseConfigured) {
    const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          response.cookies.set(LANGUAGE_COOKIE, firstSegment, { path: '/', sameSite: 'lax', maxAge: 60 * 60 * 24 * 365 });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
          for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
        },
      },
    });
    await supabase.auth.getClaims();
  }

  return response;
}

export const config = {
  matcher: [
    // Skip Next.js internals and static files (anything with a file extension).
    '/((?!_next/|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)',
  ],
};
