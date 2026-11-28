// M7.6 session restore after the app is killed: the phone keeps the Supabase session in the
// Keychain/Keystore (expo-secure-store), split into chunks. Here the secure store is an in-memory map
// that survives a "restart" (the module is loaded again), like the real Keychain does.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const keychain = new Map<string, string>();
let failWritesAfter = Infinity;

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {} }));
vi.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'after-first-unlock',
  getItemAsync: async (key: string) => keychain.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    if (failWritesAfter-- <= 0) throw new Error('app killed during write');
    // The real store refuses large values; the module must never send one.
    if (value.length > 2048) throw new Error('value too large for secure storage');
    keychain.set(key, value);
  },
  deleteItemAsync: async (key: string) => void keychain.delete(key),
}));

async function freshApp() {
  vi.resetModules();
  return (await import('../../apps/mobile/src/lib/secure-storage')).authStorage as {
    getItem: (k: string) => Promise<string | null>;
    setItem: (k: string, v: string) => Promise<void>;
    removeItem: (k: string) => Promise<void>;
  };
}

// A realistic session is well over 2 KB (two tokens plus the user record).
const session = JSON.stringify({ access_token: 'a'.repeat(1200), refresh_token: 'r'.repeat(40), user: { id: 'u', email: 'fake@example.test', meta: 'm'.repeat(2500) } });
const KEY = 'sb-project-auth-token';

beforeEach(() => {
  keychain.clear();
  failWritesAfter = Infinity;
});

describe('session restore after the app is killed (M7.6)', () => {
  it('a large session survives a restart, read back exactly', async () => {
    await (await freshApp()).setItem(KEY, session);
    expect([...keychain.keys()].filter((k) => k.startsWith(KEY)).length).toBeGreaterThan(2);
    expect(await (await freshApp()).getItem(KEY)).toBe(session);
  });

  it('a write interrupted by the app being killed reads as "signed out", never as a broken session', async () => {
    const app = await freshApp();
    failWritesAfter = 1; // the first chunk is written, then the app dies
    await expect(app.setItem(KEY, session)).rejects.toThrow('app killed');
    expect(await (await freshApp()).getItem(KEY)).toBeNull();
  });

  it('a shorter session replacing a longer one leaves no stale pieces', async () => {
    const app = await freshApp();
    await app.setItem(KEY, session);
    await app.setItem(KEY, '{"short":true}');
    expect(await (await freshApp()).getItem(KEY)).toBe('{"short":true}');
    expect([...keychain.keys()].filter((k) => k.startsWith(KEY))).toHaveLength(2);
  });

  it('signing out removes every piece', async () => {
    const app = await freshApp();
    await app.setItem(KEY, session);
    await app.removeItem(KEY);
    expect([...keychain.keys()].filter((k) => k.startsWith(KEY))).toHaveLength(0);
  });
});
