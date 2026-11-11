import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // API tests talk to the Supabase dev project over the network.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // One file at a time keeps auth rate limits and shared settings predictable.
    fileParallelism: false,
  },
});
