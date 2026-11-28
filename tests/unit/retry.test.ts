// M7.6 poor connectivity: what is tried again, and what is not.
import { describe, expect, it, vi } from 'vitest';

import { retryingFetch, retryOnNetwork } from '../../packages/shared/src/retry';

const ok = () => new Response('[]', { status: 200 });
const dropped = () => Promise.reject(new TypeError('Failed to fetch'));

describe('retryingFetch', () => {
  it('tries a read again when the network drops, then succeeds', async () => {
    const base = vi.fn().mockImplementationOnce(dropped).mockImplementationOnce(dropped).mockImplementation(async () => ok());
    const response = await retryingFetch(base, [0, 0])('https://example.test/rest/v1/shipments', { method: 'GET' });
    expect(response.status).toBe(200);
    expect(base).toHaveBeenCalledTimes(3);
  });

  it('gives up after the last attempt', async () => {
    const base = vi.fn().mockImplementation(dropped);
    await expect(retryingFetch(base, [0, 0])('https://example.test/x')).rejects.toThrow('Failed to fetch');
    expect(base).toHaveBeenCalledTimes(3);
  });

  it('never repeats a write by itself (it may already have arrived)', async () => {
    const base = vi.fn().mockImplementation(dropped);
    await expect(retryingFetch(base, [0, 0])('https://example.test/rest/v1/rpc/x', { method: 'POST' })).rejects.toThrow();
    expect(base).toHaveBeenCalledTimes(1);
  });

  it('does not retry a server answer (even an error)', async () => {
    const base = vi.fn().mockResolvedValue(new Response('{}', { status: 500 }));
    expect((await retryingFetch(base, [0, 0])('https://example.test/x')).status).toBe(500);
    expect(base).toHaveBeenCalledTimes(1);
  });
});

describe('retryOnNetwork', () => {
  it('repeats a keyed call only while the network is the problem', async () => {
    const run = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: { message: 'TypeError: Failed to fetch', code: '' } })
      .mockResolvedValueOnce({ data: [{ id: 'a' }], error: null });
    expect((await retryOnNetwork(run, [0, 0])).data).toEqual([{ id: 'a' }]);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('returns a server refusal at once', async () => {
    const run = vi.fn().mockResolvedValue({ data: null, error: { code: '23514', message: 'check', hint: 'date_too_soon' } });
    expect((await retryOnNetwork(run, [0, 0])).error).toMatchObject({ hint: 'date_too_soon' });
    expect(run).toHaveBeenCalledTimes(1);
  });
});
