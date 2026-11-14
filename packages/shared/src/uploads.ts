// Client-side upload checks (the first of three: app, bucket, upload-finalise). They mirror the
// bucket limits set in supabase/migrations/20261114083355_storage_and_driver_documents.sql and
// app_settings uploads.* (D-12). The server checks again; these only give early, friendly errors.

export const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;

const IMAGES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const IMAGES_AND_PDF = [...IMAGES, 'application/pdf'] as const;

export const UPLOAD_BUCKETS = {
  'driver-documents': IMAGES_AND_PDF,
  'shipment-photos': IMAGES,
  'goods-receipts': IMAGES_AND_PDF,
  'payment-proofs': IMAGES_AND_PDF,
  'delivery-evidence': IMAGES,
} as const satisfies Record<string, readonly string[]>;

export type UploadBucket = keyof typeof UPLOAD_BUCKETS;

export const DRIVER_DOCUMENT_TYPES = ['driving_licence', 'health_certificate', 'vehicle_registration', 'other'] as const;
export type DriverDocumentType = (typeof DRIVER_DOCUMENT_TYPES)[number];

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

/** Normalises what pickers report ("image/jpg", missing type) using the file name as a fallback. */
export function normaliseMimeType(mimeType: string | null | undefined, fileName?: string | null): string | null {
  const type = mimeType?.toLowerCase().trim();
  if (type === 'image/jpg' || type === 'image/pjpeg') return 'image/jpeg';
  if (type) return type;
  const ext = fileName?.split('.').pop()?.toLowerCase();
  const match = Object.entries(EXTENSIONS).find(([, e]) => e === ext || (ext === 'jpeg' && e === 'jpg'));
  return match?.[0] ?? null;
}

export function extensionForMime(mimeType: string): string {
  return EXTENSIONS[mimeType] ?? 'bin';
}

/** Returns an i18n key for the problem with this file, or null when it may be uploaded. */
export function checkUploadFile(
  bucket: UploadBucket,
  file: { mimeType: string | null; size: number | null | undefined },
): 'upload.errors.type' | 'upload.errors.tooLarge' | 'upload.errors.empty' | null {
  if (!file.mimeType || !(UPLOAD_BUCKETS[bucket] as readonly string[]).includes(file.mimeType)) return 'upload.errors.type';
  if (file.size != null && file.size <= 0) return 'upload.errors.empty';
  if (file.size != null && file.size > UPLOAD_MAX_BYTES) return 'upload.errors.tooLarge';
  return null;
}

/** Storage path for a new upload: `<owner folder>/<sub folder>/<random>.<ext>`. */
export function uploadPath(ownerFolder: string, subFolder: string, mimeType: string, randomId: string): string {
  return `${ownerFolder}/${subFolder}/${randomId}.${extensionForMime(mimeType)}`;
}

/** upload-finalise error codes → i18n keys. */
export function uploadErrorKey(code: string | null | undefined): string {
  switch (code) {
    case 'file_type_mismatch':
      return 'upload.errors.mismatch';
    case 'too_large':
      return 'upload.errors.tooLarge';
    case 'expired':
      return 'upload.errors.expired';
    case 'expiry_required':
      return 'upload.errors.expiryRequired';
    case 'not_allowed':
    case 'wrong_folder':
      return 'upload.errors.notAllowed';
    case 'network':
      return 'upload.errors.network';
    default:
      return 'upload.errors.failed';
  }
}
