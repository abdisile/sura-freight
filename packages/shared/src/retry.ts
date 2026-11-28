// Poor connectivity (M7.6). Mobile data in Ethiopia drops in and out; a request that fails on the
// way should be tried again when that is safe, without the person noticing.
import { isNetworkError, type ApiError } from './errors';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
export const RETRY_DELAYS_MS = [800, 2500];

type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/**
 * A fetch for the Supabase client that tries reads (GET, HEAD) again when the network fails.
 * Writes are not retried here: a write may have reached the server even though the answer was lost,
 * so repeating it is only safe where the server recognises the repeat (see retryOnNetwork).
 */
export function retryingFetch(base: Fetch = (input, init) => globalThis.fetch(input, init), delays: number[] = RETRY_DELAYS_MS): Fetch {
  return async (input, init) => {
    const method = (init?.method ?? (typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET')).toUpperCase();
    const isRead = method === 'GET' || method === 'HEAD';
    for (let attempt = 0; ; attempt++) {
      try {
        return await base(input, init);
      } catch (error) {
        if (!isRead || attempt >= delays.length || init?.signal?.aborted) throw error;
        await sleep(delays[attempt]);
      }
    }
  };
}

/**
 * Runs a Supabase call again when it failed because of the network. Only for calls the server makes
 * safe to repeat with an idempotency key (a repeat returns the first result instead of acting twice).
 */
export async function retryOnNetwork<T extends { error: ApiError }>(run: () => PromiseLike<T>, delays: number[] = RETRY_DELAYS_MS): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const result = await run();
    if (!isNetworkError(result.error) || attempt >= delays.length) return result;
    await sleep(delays[attempt]);
  }
}
