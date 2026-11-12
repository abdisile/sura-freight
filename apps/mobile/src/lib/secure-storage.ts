import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Session storage for Supabase Auth on the phone: the iOS Keychain / Android Keystore via
 * expo-secure-store, never plain AsyncStorage (CLAUDE.md, M3.1).
 *
 * Secure storage is meant for small values, and a session (access + refresh token + user) can
 * exceed 2 KB, so values are split into chunks: `<key>__0`, `<key>__1`, ... plus `<key>__n`
 * holding the chunk count. The count is written last, so an interrupted write reads back as
 * "no session" (the person signs in again) rather than a corrupted one.
 */
const CHUNK_SIZE = 1800;
const options: SecureStore.SecureStoreOptions = {
  // Readable after the phone has been unlocked once (so tokens can refresh in the background),
  // and never copied to another device by a backup restore.
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

const countKey = (key: string) => `${key}__n`;
const chunkKey = (key: string, index: number) => `${key}__${index}`;

async function getItem(key: string): Promise<string | null> {
  const count = Number(await SecureStore.getItemAsync(countKey(key), options));
  if (!count) return null;
  const parts = await Promise.all(
    Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(chunkKey(key, i), options)),
  );
  return parts.some((part) => part === null) ? null : parts.join('');
}

async function removeItem(key: string): Promise<void> {
  const count = Number(await SecureStore.getItemAsync(countKey(key), options));
  await SecureStore.deleteItemAsync(countKey(key), options);
  await Promise.all(Array.from({ length: count || 0 }, (_, i) => SecureStore.deleteItemAsync(chunkKey(key, i), options)));
}

async function setItem(key: string, value: string): Promise<void> {
  await removeItem(key);
  const chunks = value.match(new RegExp(`[\\s\\S]{1,${CHUNK_SIZE}}`, 'g')) ?? [''];
  await Promise.all(chunks.map((chunk, i) => SecureStore.setItemAsync(chunkKey(key, i), chunk, options)));
  await SecureStore.setItemAsync(countKey(key), String(chunks.length), options);
}

/** Keychain-backed on iOS/Android. The web preview (development only) uses browser storage. */
export const authStorage = Platform.OS === 'web' ? AsyncStorage : { getItem, setItem, removeItem };
