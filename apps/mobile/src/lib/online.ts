// Poor connectivity (M7.6): whether the phone has a working connection.
import { addNetworkStateListener, useNetworkState, type NetworkState } from 'expo-network';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

// Only say "offline" when the phone is sure. Unknown (undefined) counts as online. On iOS
// isInternetReachable simply repeats isConnected; on Android it is false on Wi-Fi without internet.
const offline = (state: NetworkState) => state.isConnected === false || state.isInternetReachable === false;

function subscribeBrowser(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

function useBrowserOnline(): boolean {
  return useSyncExternalStore(subscribeBrowser, () => navigator.onLine, () => true);
}

function useDeviceOnline(): boolean {
  return !offline(useNetworkState());
}

/** False while the phone (or the browser, in the web preview) is offline. */
export const useOnline: () => boolean = Platform.OS === 'web' ? useBrowserOnline : useDeviceOnline;

/** Calls back each time the connection returns after being lost. Returns a function that stops listening. */
export function onReconnect(callback: () => void): () => void {
  if (Platform.OS === 'web') {
    window.addEventListener('online', callback);
    return () => window.removeEventListener('online', callback);
  }
  let wasOffline = false;
  const subscription = addNetworkStateListener((state) => {
    if (offline(state)) wasOffline = true;
    else if (wasOffline) {
      wasOffline = false;
      callback();
    }
  });
  return () => subscription.remove();
}
