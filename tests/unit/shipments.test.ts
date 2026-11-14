import { describe, expect, it } from 'vitest';

import { fieldErrors } from '../../packages/shared/src/auth/schemas';
import {
  coordsFromMapsUrl,
  earliestCollectionDate,
  goodsSchema,
  isValidReference,
  placeSchema,
  referenceCheckChar,
  scheduleSchema,
} from '../../packages/shared/src/shipments';

const errs = (result: { error?: Parameters<typeof fieldErrors>[0] }) => fieldErrors(result.error!);

describe('reference numbers (D-28)', () => {
  it('builds a check letter that matches the database (FE-2611-00001-?)', () => {
    // Same value as checked in supabase/tests/004_shipments.sql.
    expect(referenceCheckChar('261100001')).toBe('H');
    expect(isValidReference('FE-2611-00001-H')).toBe(true);
    expect(isValidReference('fe-2611-00001-h')).toBe(true);
  });

  it('catches a mistyped digit and two swapped neighbours', () => {
    expect(isValidReference('FE-2611-00002-H')).toBe(false);
    expect(isValidReference('FE-2611-00010-H')).toBe(false);
    for (let n = 0; n < 2000; n++) {
      const digits = `2611${String(n).padStart(5, '0')}`;
      const letter = referenceCheckChar(digits);
      for (let i = 0; i < digits.length - 1; i++) {
        if (digits[i] === digits[i + 1]) continue;
        const swapped = digits.slice(0, i) + digits[i + 1] + digits[i] + digits.slice(i + 2);
        expect(referenceCheckChar(swapped)).not.toBe(letter);
      }
    }
  });
});

describe('locations (D-17)', () => {
  it('reads coordinates only from links that plainly contain them', () => {
    expect(coordsFromMapsUrl('https://www.google.com/maps/@9.0301,38.7406,15z')).toEqual({ lat: 9.0301, lng: 38.7406 });
    expect(coordsFromMapsUrl('https://maps.google.com/?q=8.5432,39.2700')).toEqual({ lat: 8.5432, lng: 39.27 });
    expect(coordsFromMapsUrl('https://maps.app.goo.gl/AbCdEf123')).toBeNull();
    expect(coordsFromMapsUrl('')).toBeNull();
  });

  it('flags missing coordinates and checks ranges', () => {
    const base = { mapsUrl: 'https://maps.app.goo.gl/x', lat: '', lng: '', region: 'oromia', city: 'Adama', directions: '' };
    const parsed = placeSchema.parse(base);
    expect(parsed.coordsMissing).toBe(true);
    expect(placeSchema.parse({ ...base, lat: '8,54', lng: '39.27' })).toMatchObject({ lat: 8.54, lng: 39.27, coordsMissing: false });
    expect(errs(placeSchema.safeParse({ ...base, lat: '95', lng: '39' }))).toMatchObject({ lat: 'errors.coordsInvalid' });
    expect(errs(placeSchema.safeParse({ ...base, lat: '9', lng: '' }))).toMatchObject({ lng: 'errors.coordsInvalid' });
    expect(errs(placeSchema.safeParse({ ...base, mapsUrl: 'not a link' }))).toMatchObject({ mapsUrl: 'errors.urlInvalid' });
    expect(errs(placeSchema.safeParse({ ...base, city: '', region: '' }))).toMatchObject({ city: 'errors.required', region: 'errors.required' });
  });
});

describe('goods and schedule', () => {
  const goods = { description: 'Fake teff sacks', cargoCategory: 'agricultural_produce', weight: '2,5', weightUnit: 't' as const, length: '', width: '', height: '', quantity: '40' };

  it('stores weight in kg and validates numbers', () => {
    expect(goodsSchema.parse(goods)).toMatchObject({ weightKg: 2500, quantity: 40, length: null });
    expect(errs(goodsSchema.safeParse({ ...goods, weight: '0' }))).toMatchObject({ weight: 'errors.mustBePositive' });
    expect(errs(goodsSchema.safeParse({ ...goods, weight: '101' }))).toMatchObject({ weight: 'errors.tooLarge' });
    expect(errs(goodsSchema.safeParse({ ...goods, quantity: '1.5' }))).toMatchObject({ quantity: 'errors.numberInvalid' });
    expect(errs(goodsSchema.safeParse({ ...goods, description: 'x', cargoCategory: '' }))).toMatchObject({
      description: 'errors.descriptionTooShort',
      cargoCategory: 'errors.chooseOne',
    });
  });

  it('needs the collection date at least the lead time ahead, in Ethiopian time', () => {
    const now = new Date('2026-11-14T22:30:00Z'); // 01:30 on 15 Nov in Addis Ababa
    expect(earliestCollectionDate(24, now)).toBe('2026-11-16');
    const schema = scheduleSchema(24, now);
    expect(errs(schema.safeParse({ date: '2026-11-15', window: 'morning', handlingNotes: '' }))).toMatchObject({ date: 'errors.dateTooSoon' });
    expect(schema.parse({ date: '2026-11-16', window: 'full_day', handlingNotes: ' Fragile ' })).toMatchObject({ handlingNotes: 'Fragile' });
  });
});
