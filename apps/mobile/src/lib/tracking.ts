// Live location during a delivery (MILESTONES 6.5, D-44; CLAUDE.md "Live tracking").
//
// - Only during an active assigned journey (status "in transit"), started by the driver's
//   "Start journey" and stopped at delivery. The database also refuses positions outside the
//   journey, so sharing stops server-side even if the phone keeps sending.
// - Real device positions only. Nothing is ever simulated.
// - Background sharing needs a development build (EAS). In Expo Go, positions are shared while the
//   app is open ("foreground" mode) and the screen says so.
// - Poor connectivity: positions are queued on the phone and uploaded in order when the
//   connection returns.
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { onReconnect } from './online';
import { getSupabase } from './supabase';

const TASK = 'freight-location-updates';
const QUEUE_KEY = 'freight.tracking.queue.v1';
const TRIP_KEY = 'freight.tracking.trip.v1';
const MAX_QUEUE = 5000;
const BATCH = 50;

type Trip = { assignmentId: string; shipmentId: string; mode: 'background' | 'foreground' };
type Point = {
  assignment_id: string;
  shipment_id: string;
  lat: number;
  lng: number;
  accuracy_m: number | null;
  speed_mps: number | null;
  heading: number | null;
  recorded_at: string;
};

export type TrackingState = { trip: Trip | null; queued: number; lastSentAt: string | null; error: string | null };

// ---------------------------------------------------------------------------------------------
// Small store the screens subscribe to (useSyncExternalStore)
// ---------------------------------------------------------------------------------------------
let state: TrackingState = { trip: null, queued: 0, lastSentAt: null, error: null };
const listeners = new Set<() => void>();
function setState(patch: Partial<TrackingState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export const trackingStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: () => state,
};

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

// ---------------------------------------------------------------------------------------------
// Queue: positions are stored first, then uploaded oldest first.
// ---------------------------------------------------------------------------------------------
async function enqueue(locations: Location.LocationObject[], trip: Trip) {
  const points: Point[] = locations
    .filter((l) => Number.isFinite(l.coords.latitude) && Number.isFinite(l.coords.longitude))
    .map((l) => ({
      assignment_id: trip.assignmentId,
      shipment_id: trip.shipmentId,
      lat: Math.round(l.coords.latitude * 1e6) / 1e6,
      lng: Math.round(l.coords.longitude * 1e6) / 1e6,
      accuracy_m: l.coords.accuracy != null ? Math.round(l.coords.accuracy * 10) / 10 : null,
      speed_mps: l.coords.speed != null && l.coords.speed >= 0 ? Math.round(l.coords.speed * 100) / 100 : null,
      heading: l.coords.heading != null && l.coords.heading >= 0 ? Math.round(l.coords.heading * 10) / 10 : null,
      recorded_at: new Date(l.timestamp).toISOString(),
    }));
  if (!points.length) return;
  const queue = await readJson<Point[]>(QUEUE_KEY, []);
  const next = [...queue, ...points].slice(-MAX_QUEUE);
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  setState({ queued: next.length });
}

let flushing = false;
/** Uploads queued positions in order. Network trouble keeps them queued for the next try. */
export async function flushQueue(): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    for (;;) {
      const queue = await readJson<Point[]>(QUEUE_KEY, []);
      if (!queue.length) break;
      const batch = queue.slice(0, BATCH);
      const { error } = await getSupabase().from('location_updates').insert(batch);
      if (error) {
        if (error.code === '42501' || error.code === '23514') {
          // The journey is over (delivered, sent back for review, or not ours): stop sharing.
          await AsyncStorage.removeItem(QUEUE_KEY);
          setState({ queued: 0 });
          await stopTracking();
        } else {
          setState({ error: 'tracking.offline' });
        }
        break;
      }
      const rest = (await readJson<Point[]>(QUEUE_KEY, [])).slice(batch.length);
      await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(rest));
      setState({ queued: rest.length, lastSentAt: batch[batch.length - 1].recorded_at, error: null });
    }
  } finally {
    flushing = false;
  }
}

// Background task: must be defined when the JS bundle loads (imported from the root layout).
if (Platform.OS !== 'web') {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
    if (error || !data?.locations?.length) return;
    const trip = await readJson<Trip | null>(TRIP_KEY, null);
    if (!trip) return;
    await enqueue(data.locations, trip);
    await flushQueue();
  });
}

const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
let watch: Location.LocationSubscription | null = null;

async function intervalMs(): Promise<number> {
  const { data } = await getSupabase().from('app_settings').select('value').eq('key', 'tracking.interval_s').maybeSingle();
  const seconds = Number(data?.value ?? 60);
  return Math.max(15, Number.isFinite(seconds) ? seconds : 60) * 1000;
}

/**
 * Starts sharing for this journey. Returns null, or an i18n key explaining why it could not.
 * Safe to call again (e.g. when the screen reopens): an active trip continues.
 */
export async function startTracking(assignmentId: string, shipmentId: string): Promise<string | null> {
  const foreground = await Location.requestForegroundPermissionsAsync();
  if (!foreground.granted) return 'tracking.permissionDenied';
  const every = await intervalMs();

  let mode: Trip['mode'] = 'foreground';
  if (Platform.OS !== 'web' && !isExpoGo && (await TaskManager.isAvailableAsync())) {
    const background = await Location.requestBackgroundPermissionsAsync();
    if (background.granted) mode = 'background';
  }
  const trip: Trip = { assignmentId, shipmentId, mode };
  await AsyncStorage.setItem(TRIP_KEY, JSON.stringify(trip));

  if (mode === 'background') {
    if (!(await Location.hasStartedLocationUpdatesAsync(TASK))) {
      await Location.startLocationUpdatesAsync(TASK, {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: every,
        distanceInterval: 30,
        deferredUpdatesInterval: every,
        pausesUpdatesAutomatically: false,
        activityType: Location.ActivityType.AutomotiveNavigation,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: 'Freight Ethiopia',
          notificationBody: 'Sharing the truck position for this delivery. Stops automatically at delivery.',
        },
      });
    }
  } else if (!watch) {
    watch = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: every, distanceInterval: 30 }, (location) => {
      void enqueue([location], trip).then(flushQueue);
    });
    // Send one position right away so the customer sees the start of the journey.
    const now = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
    if (now) await enqueue([now], trip);
  }
  setState({ trip, error: null });
  await flushQueue();
  return null;
}

/** Stops sharing (delivery submitted, sent back, sign-out). Unsent positions are tried once more. */
export async function stopTracking(): Promise<void> {
  watch?.remove();
  watch = null;
  if (Platform.OS !== 'web' && (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false))) {
    await Location.stopLocationUpdatesAsync(TASK).catch(() => {});
  }
  await AsyncStorage.removeItem(TRIP_KEY);
  setState({ trip: null });
}

/** Restores the store after the app restarts (a background trip keeps running natively). */
export async function restoreTracking(): Promise<Trip | null> {
  const trip = await readJson<Trip | null>(TRIP_KEY, null);
  const queue = await readJson<Point[]>(QUEUE_KEY, []);
  setState({ trip, queued: queue.length });
  if (queue.length) void flushQueue();
  return trip;
}

// Back online (M7.6): send what was queued at once instead of waiting for the next position.
onReconnect(() => void flushQueue());

export const trackingIsBackgroundCapable = Platform.OS !== 'web' && !isExpoGo;
