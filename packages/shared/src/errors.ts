/** The parts of a PostgREST, RPC, Storage or Auth error the apps look at. */
export type ApiError = { code?: string | null; message?: string | null; status?: number } | null | undefined;

// The server answered: a Postgres error code (5 characters, e.g. 23514) or a PostgREST one (PGRST116).
const fromServer = (code: string) => /^[0-9A-Z]{5}$/.test(code) || code.startsWith('PGRST');

/**
 * True only when the request never reached the server (offline, timeout, DNS). The message differs per
 * platform: "Failed to fetch" (Chrome), "Load failed" (Safari), "NetworkError…" (Firefox),
 * "Network request failed" (React Native).
 */
export function isNetworkError(error: ApiError): boolean {
  if (!error) return false;
  if (error.code && fromServer(error.code)) return false;
  if (error.status === 0) return true;
  return /fetch|network|load failed|timed? ?out|abort|ECONN|ENOTFOUND|EAI_AGAIN/i.test(`${error.message ?? ''} ${error.code ?? ''}`);
}

/**
 * The i18n key for an error a screen does not explain itself (M7.1): "No connection" only when the
 * request never arrived, otherwise "Something went wrong". Saying "check your internet" for a server
 * refusal sends people looking for the wrong problem.
 */
export function fallbackErrorKey(error: ApiError): string {
  return isNetworkError(error) ? 'errors.network' : 'errors.unknown';
}
