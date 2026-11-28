// Upload module (MILESTONES 3.7, ARCHITECTURE.md §5).
//
// 1. Pick a file (camera, photo library or PDF). Photos are taken as JPEG without EXIF, so no
//    GPS location ever leaves the phone inside a photo.
// 2. Check type and size on the phone (the first of three checks).
// 3. Upload with the TUS resumable protocol: if the connection drops, the upload continues from
//    where it stopped, retrying with growing pauses. Unfinished uploads are remembered, so they
//    also resume after the app is closed (resumePendingUploads).
// 4. Ask the upload-finalise function to check the file's real content and record it.
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  checkUploadFile,
  extensionForMime,
  normaliseMimeType,
  uploadErrorKey,
  uploadPath,
  type DriverDocumentType,
  type UploadBucket,
} from '@freight/shared';
import { FunctionsHttpError } from '@supabase/supabase-js';
import * as Crypto from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { Upload, type PreviousUpload, type UrlStorage } from 'tus-js-client';

import { getSupabase } from './supabase';

export type PickedFile = { uri: string; name: string; mimeType: string | null; size: number | null };

export type UploadPhase = 'uploading' | 'waiting' | 'checking' | 'done' | 'failed';
export type UploadState = { phase: UploadPhase; percent: number; errorKey?: string; documentId?: string };

export class UploadError extends Error {
  constructor(public readonly key: string) {
    super(key);
  }
}

// ---------------------------------------------------------------------------------------------
// Picking
// ---------------------------------------------------------------------------------------------

const imageOptions: ImagePicker.ImagePickerOptions = {
  mediaTypes: 'images',
  quality: 0.8, // re-encodes as JPEG, which also keeps files well under 10 MB
  exif: false,
  preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible, // HEIC → JPEG on iPhone
};

/** Opens the camera or photo library. Returns null if the person cancels. */
export async function pickImage(source: 'camera' | 'library'): Promise<PickedFile | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new UploadError('upload.permissionCamera');
  }
  const result =
    source === 'camera' ? await ImagePicker.launchCameraAsync(imageOptions) : await ImagePicker.launchImageLibraryAsync(imageOptions);
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  const name = asset.fileName ?? asset.uri.split('/').pop() ?? 'photo.jpg';
  return { uri: asset.uri, name, mimeType: normaliseMimeType(asset.mimeType, name), size: asset.fileSize ?? null };
}

/** Opens the document picker for a PDF. Returns null if the person cancels. */
export async function pickPdf(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  return { uri: asset.uri, name: asset.name, mimeType: normaliseMimeType(asset.mimeType, asset.name), size: asset.size ?? null };
}

// ---------------------------------------------------------------------------------------------
// Remembering unfinished uploads (survives closing the app)
// ---------------------------------------------------------------------------------------------

const TUS_KEY = 'freight.uploads.tus.v1';
const JOBS_KEY = 'freight.uploads.jobs.v1';

type StoredTus = PreviousUpload & { fingerprint: string };

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Where tus remembers the server address of each unfinished upload, so it can continue it. */
const urlStorage: UrlStorage = {
  findAllUploads: () => readJson<StoredTus[]>(TUS_KEY, []),
  async findUploadsByFingerprint(fingerprint) {
    return (await readJson<StoredTus[]>(TUS_KEY, [])).filter((u) => u.fingerprint === fingerprint);
  },
  async removeUpload(key) {
    const all = await readJson<StoredTus[]>(TUS_KEY, []);
    await AsyncStorage.setItem(TUS_KEY, JSON.stringify(all.filter((u) => u.urlStorageKey !== key)));
  },
  async addUpload(fingerprint, upload) {
    const all = await readJson<StoredTus[]>(TUS_KEY, []);
    const key = `${fingerprint}#${Date.now()}`;
    all.push({ ...upload, fingerprint, urlStorageKey: key });
    await AsyncStorage.setItem(TUS_KEY, JSON.stringify(all.slice(-20)));
    return key;
  },
};

type BaseJob = {
  bucket: UploadBucket;
  path: string;
  /** The account that started the upload; other accounts on the same phone never send it. */
  ownerId: string;
  file: PickedFile & { mimeType: string };
  uploaded: boolean;
};
export type DriverDocumentJob = BaseJob & { kind: 'driver-document'; docType: DriverDocumentType; expiryDate: string | null };
export type ShipmentFileJob = BaseJob & { kind: 'shipment-file'; shipmentId: string };
export type UploadJob = DriverDocumentJob | ShipmentFileJob;

async function saveJob(job: UploadJob) {
  const jobs = await readJson<UploadJob[]>(JOBS_KEY, []);
  await AsyncStorage.setItem(JOBS_KEY, JSON.stringify([...jobs.filter((j) => j.path !== job.path), job]));
}
async function removeJob(path: string) {
  const jobs = await readJson<UploadJob[]>(JOBS_KEY, []);
  await AsyncStorage.setItem(JOBS_KEY, JSON.stringify(jobs.filter((j) => j.path !== path)));
}

/** Unfinished uploads from earlier (e.g. the app was closed while offline). */
export async function pendingUploads(): Promise<UploadJob[]> {
  return readJson<UploadJob[]>(JOBS_KEY, []);
}

// ---------------------------------------------------------------------------------------------
// Uploading
// ---------------------------------------------------------------------------------------------

const TUS_CHUNK_SIZE = 6 * 1024 * 1024; // Supabase Storage requires exactly 6 MB chunks
const RETRY_DELAYS = [0, 1000, 3000, 5000, 10000, 20000];
const WAIT_BETWEEN_ROUNDS_MS = 15000;
const MAX_ROUNDS = 40; // about 10 minutes of trying before asking the person to retry

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A failure worth retrying: no answer at all, a timeout, a conflict being resolved, or a server error. */
function isTransient(status: number | undefined) {
  return status === undefined || status === 0 || status === 408 || status === 409 || status === 423 || status === 429 || status >= 500;
}

async function accessToken(): Promise<string> {
  const { data } = await getSupabase().auth.getSession();
  if (!data.session) throw new UploadError('upload.errors.notAllowed');
  return data.session.access_token;
}

async function tusSource(file: PickedFile): Promise<Blob | { uri: string; name: string; type: string; size?: number }> {
  if (Platform.OS === 'web') return (await fetch(file.uri)).blob();
  return { uri: file.uri, name: file.name, type: file.mimeType ?? 'application/octet-stream', size: file.size ?? undefined };
}

export type UploadHandle = { promise: Promise<UploadState>; cancel: () => void };

function runUpload(job: UploadJob, onState: (state: UploadState) => void): UploadHandle {
  let cancelled = false;
  let current: Upload | null = null;
  let shown = 0;
  const report = (state: UploadState) => {
    if (!cancelled) onState(state);
  };
  // React Native's network layer can report more bytes sent than the file has (it counts its own
  // overhead), so progress is capped at 99 until the server confirms, and never goes backwards.
  const progressPercent = (sent: number, total: number) => {
    const raw = total > 0 ? Math.floor((sent / total) * 100) : 0;
    shown = Math.max(shown, Math.min(99, Math.max(0, raw)));
    return shown;
  };

  const transfer = async (): Promise<void> => {
    const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
    const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
    const source = await tusSource(job.file);
    for (let round = 0; round < MAX_ROUNDS; round++) {
      if (cancelled) throw new UploadError('cancelled');
      const status = await new Promise<number | 'ok'>((resolve) => {
        const upload = new Upload(source, {
          endpoint: `${url}/storage/v1/upload/resumable`,
          chunkSize: TUS_CHUNK_SIZE,
          retryDelays: RETRY_DELAYS,
          urlStorage,
          fingerprint: async () => `freight:${job.path}`,
          storeFingerprintForResuming: true,
          removeFingerprintOnSuccess: true,
          uploadDataDuringCreation: true,
          headers: { apikey: anonKey, 'x-upsert': 'false' },
          metadata: { bucketName: job.bucket, objectName: job.path, contentType: job.file.mimeType, cacheControl: '3600' },
          // A fresh token for every request: long retries can outlive a session token.
          onBeforeRequest: async (req) => {
            req.setHeader('Authorization', `Bearer ${await accessToken()}`);
          },
          onShouldRetry: (err) => isTransient(err.originalResponse?.getStatus()),
          onProgress: (sent, total) => report({ phase: 'uploading', percent: progressPercent(sent, total) }),
          onSuccess: () => resolve('ok'),
          onError: (err) => resolve((err as { originalResponse?: { getStatus(): number } }).originalResponse?.getStatus() ?? 0),
        });
        current = upload;
        upload
          .findPreviousUploads()
          .then((previous) => {
            if (previous[0]) upload.resumeFromPreviousUpload(previous[0]);
            upload.start();
          })
          .catch(() => upload.start());
      });
      if (status === 'ok') return;
      if (!isTransient(status)) throw new UploadError(status === 413 ? 'upload.errors.tooLarge' : status === 415 ? 'upload.errors.type' : 'upload.errors.failed');
      // Offline or the server is busy: wait, then continue from where the upload stopped.
      report({ phase: 'waiting', percent: shown });
      await sleep(WAIT_BETWEEN_ROUNDS_MS);
    }
    throw new UploadError('upload.errors.network');
  };

  const finalise = async (): Promise<string> => {
    for (let attempt = 0; attempt < MAX_ROUNDS; attempt++) {
      if (cancelled) throw new UploadError('cancelled');
      const { data, error } = await getSupabase().functions.invoke<{ id: string; status: string }>('upload-finalise', {
        body:
          job.kind === 'driver-document'
            ? { bucket: job.bucket, path: job.path, docType: job.docType, expiryDate: job.expiryDate }
            : { bucket: job.bucket, path: job.path },
      });
      if (!error && data?.id) return data.id;
      if (error instanceof FunctionsHttpError) {
        const response = error.context as Response;
        const body = (await response.json().catch(() => ({}))) as { code?: string };
        if (!isTransient(response.status)) throw new UploadError(uploadErrorKey(body.code));
      }
      report({ phase: 'waiting', percent: 100 });
      await sleep(Math.min(WAIT_BETWEEN_ROUNDS_MS, 1000 * 2 ** attempt));
      report({ phase: 'checking', percent: 100 });
    }
    throw new UploadError('upload.errors.network');
  };

  const promise = (async (): Promise<UploadState> => {
    try {
      if (!job.uploaded) {
        report({ phase: 'uploading', percent: shown });
        await transfer();
        job.uploaded = true;
        await saveJob(job);
      }
      report({ phase: 'checking', percent: 100 });
      const documentId = await finalise();
      await removeJob(job.path);
      const done: UploadState = { phase: 'done', percent: 100, documentId };
      report(done);
      return done;
    } catch (err) {
      const key = err instanceof UploadError ? err.key : 'upload.errors.failed';
      // Permanent problems (wrong type, expired...) are forgotten; network trouble stays resumable.
      if (key !== 'upload.errors.network' && key !== 'cancelled') await removeJob(job.path);
      const failed: UploadState = { phase: 'failed', percent: 0, errorKey: key };
      report(failed);
      return failed;
    }
  })();

  return {
    promise,
    cancel: () => {
      cancelled = true;
      void current?.abort();
      void removeJob(job.path);
    },
  };
}

/**
 * Uploads a driver document and records it. Throws UploadError (with an i18n key) at once if the
 * file is the wrong type or too large; later problems arrive as a 'failed' state.
 */
export async function uploadDriverDocument(params: {
  file: PickedFile;
  docType: DriverDocumentType;
  expiryDate: string | null;
  onState: (state: UploadState) => void;
}): Promise<UploadHandle> {
  const bucket: UploadBucket = 'driver-documents';
  const problem = checkUploadFile(bucket, params.file);
  if (problem) throw new UploadError(problem);
  const { data } = await getSupabase().auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new UploadError('upload.errors.notAllowed');

  const job: DriverDocumentJob = {
    kind: 'driver-document',
    bucket,
    ownerId: userId,
    path: uploadPath(userId, params.docType, params.file.mimeType!, Crypto.randomUUID()),
    file: { ...params.file, mimeType: params.file.mimeType! },
    docType: params.docType,
    expiryDate: params.expiryDate,
    uploaded: false,
  };
  await saveJob(job);
  return runUpload(job, params.onState);
}

/**
 * Uploads a goods photo, goods receipt or payment proof (customer; folder = shipment id) or a
 * delivery photo (driver; folder = assignment id). Each kind has its own private bucket.
 * Throws UploadError at once for a wrong type or size; later problems arrive as a 'failed' state.
 */
export async function uploadShipmentFile(params: {
  file: PickedFile;
  shipmentId: string;
  kind: 'goods_photo' | 'goods_receipt' | 'payment_proof' | 'delivery_photo';
  onState: (state: UploadState) => void;
}): Promise<UploadHandle> {
  const buckets = { goods_photo: 'shipment-photos', goods_receipt: 'goods-receipts', payment_proof: 'payment-proofs', delivery_photo: 'delivery-evidence' } as const;
  const bucket: UploadBucket = buckets[params.kind];
  const problem = checkUploadFile(bucket, params.file);
  if (problem) throw new UploadError(problem);
  const { data } = await getSupabase().auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new UploadError('upload.errors.notAllowed');

  const mimeType = params.file.mimeType!;
  const job: ShipmentFileJob = {
    kind: 'shipment-file',
    bucket,
    ownerId: userId,
    shipmentId: params.shipmentId,
    path: `${params.shipmentId}/${Crypto.randomUUID()}.${extensionForMime(mimeType)}`,
    file: { ...params.file, mimeType },
    uploaded: false,
  };
  await saveJob(job);
  return runUpload(job, params.onState);
}

/** Continues uploads of one kind left unfinished earlier, e.g. after the app was closed while offline. */
export async function resumePendingUploads<K extends UploadJob['kind']>(
  kind: K,
  onState: (job: Extract<UploadJob, { kind: K }>, state: UploadState) => void,
): Promise<UploadHandle[]> {
  const { data } = await getSupabase().auth.getSession();
  const userId = data.session?.user.id;
  const jobs = await pendingUploads();
  // Jobs saved before owners were recorded belong to whoever's folder the path starts with.
  const owner = (j: UploadJob) => j.ownerId ?? j.path.split('/')[0];
  // Uploads belonging to another account on this phone are dropped, never sent.
  for (const job of jobs.filter((j) => !userId || owner(j) !== userId)) await removeJob(job.path);
  if (!userId) return [];
  return jobs
    .filter((j): j is Extract<UploadJob, { kind: K }> => owner(j) === userId && (j.kind ?? 'driver-document') === kind)
    .map((job) => runUpload(job, (state) => onState(job, state)));
}
