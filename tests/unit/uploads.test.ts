import { describe, expect, it } from 'vitest';

import { checkUploadFile, normaliseMimeType, uploadErrorKey, uploadPath, UPLOAD_MAX_BYTES } from '../../packages/shared/src/uploads';
import { detectMimeType } from '../../supabase/functions/_shared/magic';

const bytes = (...values: (number | string)[]) =>
  new Uint8Array(values.flatMap((v) => (typeof v === 'string' ? Array.from(v, (c) => c.charCodeAt(0)) : [v])));

describe('magic bytes (upload-finalise)', () => {
  it('recognises the supported types', () => {
    expect(detectMimeType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(detectMimeType(bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
    expect(detectMimeType(bytes('RIFF', 0, 0, 0, 0, 'WEBP'))).toBe('image/webp');
    expect(detectMimeType(bytes('%PDF-1.7'))).toBe('application/pdf');
  });

  it('refuses everything else, including look-alikes', () => {
    expect(detectMimeType(bytes('<html>'))).toBeNull();
    expect(detectMimeType(bytes('<svg xmlns'))).toBeNull();
    expect(detectMimeType(bytes('RIFF', 0, 0, 0, 0, 'WAVE'))).toBeNull();
    expect(detectMimeType(bytes(0xff, 0xd8))).toBeNull();
    expect(detectMimeType(new Uint8Array())).toBeNull();
  });
});

describe('client upload checks', () => {
  it('accepts allowed types under the limit', () => {
    expect(checkUploadFile('driver-documents', { mimeType: 'application/pdf', size: 1000 })).toBeNull();
    expect(checkUploadFile('shipment-photos', { mimeType: 'image/jpeg', size: UPLOAD_MAX_BYTES })).toBeNull();
  });

  it('refuses wrong types, empty and oversized files', () => {
    expect(checkUploadFile('shipment-photos', { mimeType: 'application/pdf', size: 1000 })).toBe('upload.errors.type');
    expect(checkUploadFile('driver-documents', { mimeType: null, size: 1000 })).toBe('upload.errors.type');
    expect(checkUploadFile('driver-documents', { mimeType: 'image/png', size: 0 })).toBe('upload.errors.empty');
    expect(checkUploadFile('driver-documents', { mimeType: 'image/png', size: UPLOAD_MAX_BYTES + 1 })).toBe('upload.errors.tooLarge');
  });

  it('normalises picker types and builds paths in the owner folder', () => {
    expect(normaliseMimeType('image/jpg')).toBe('image/jpeg');
    expect(normaliseMimeType(null, 'scan.PDF')).toBe('application/pdf');
    expect(normaliseMimeType(undefined, 'photo.jpeg')).toBe('image/jpeg');
    expect(normaliseMimeType(undefined, 'notes.txt')).toBeNull();
    expect(uploadPath('u1', 'driving_licence', 'image/jpeg', 'abc')).toBe('u1/driving_licence/abc.jpg');
  });

  it('maps server answers to translated messages', () => {
    expect(uploadErrorKey('file_type_mismatch')).toBe('upload.errors.mismatch');
    expect(uploadErrorKey('wrong_folder')).toBe('upload.errors.notAllowed');
    expect(uploadErrorKey('something_new')).toBe('upload.errors.failed');
  });
});
