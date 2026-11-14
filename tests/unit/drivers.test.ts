import { describe, expect, it } from 'vitest';

import { fieldErrors } from '../../packages/shared/src/auth/schemas';
import { driverDetailsSchema, normalisePlate, parseDecimal, todayIso, vehicleSchema } from '../../packages/shared/src/drivers';

const nextYear = `${new Date().getFullYear() + 1}-06-30`;

describe('driver details form', () => {
  const valid = {
    licenceNumber: ' ET-123456 ',
    licenceExpiry: nextYear,
    experienceYears: '7',
    freightExperience: '',
    regions: ['oromia'],
    routes: '  ',
    emergencyName: 'Fake Contact',
    emergencyRelationship: '',
    emergencyPhone: '0911 22 33 44',
  };

  it('accepts a complete form and normalises it', () => {
    const result = driverDetailsSchema.safeParse(valid);
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({
      licenceNumber: 'ET-123456',
      experienceYears: 7,
      freightExperience: null,
      routes: null,
      emergencyPhone: '+251911223344',
    });
  });

  it('refuses an expired licence, no regions and a bad phone', () => {
    const result = driverDetailsSchema.safeParse({ ...valid, licenceExpiry: todayIso(), regions: [], emergencyPhone: '12' });
    expect(fieldErrors(result.error!)).toMatchObject({
      licenceExpiry: 'errors.dateInPast',
      regions: 'errors.chooseOne',
      emergencyPhone: 'errors.phoneAnyInvalid',
    });
  });

  it('accepts an international emergency number', () => {
    expect(driverDetailsSchema.safeParse({ ...valid, emergencyPhone: '+44 7700 900123' }).success).toBe(true);
  });

  it('needs whole years of experience', () => {
    expect(fieldErrors(driverDetailsSchema.safeParse({ ...valid, experienceYears: '2.5' }).error!)).toEqual({ experienceYears: 'errors.numberInvalid' });
  });
});

describe('vehicle form', () => {
  const valid = {
    categoryCode: 'lorry',
    brand: 'Isuzu',
    model: 'FSR',
    plate: 'aa 3 12345',
    capacity: '12,5',
    capacityUnit: 't' as const,
    length: '',
    width: '240',
    height: '',
    odometer: '150000',
    odometerUnit: 'km' as const,
  };

  it('stores capacity in kilograms and normalises the plate', () => {
    const result = vehicleSchema.safeParse(valid);
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({ plate: 'AA312345', capacityKg: 12500, length: null, width: 240, odometer: 150000 });
  });

  it('refuses zero capacity, a bad plate and a missing type', () => {
    const result = vehicleSchema.safeParse({ ...valid, capacity: '0', plate: 'AA#1', categoryCode: '' });
    expect(fieldErrors(result.error!)).toMatchObject({
      capacity: 'errors.mustBePositive',
      plate: 'errors.plateInvalid',
      categoryCode: 'errors.chooseOne',
    });
  });

  it('refuses a capacity above 100 tonnes', () => {
    expect(fieldErrors(vehicleSchema.safeParse({ ...valid, capacity: '101' }).error!)).toEqual({ capacity: 'errors.tooLarge' });
  });
});

describe('helpers', () => {
  it('parses decimals with comma or point', () => {
    expect(parseDecimal('12,5')).toBe(12.5);
    expect(parseDecimal(' 7 ')).toBe(7);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNaN();
  });
  it('normalises plates like the database does', () => {
    expect(normalisePlate(' aa 3 123 45 ')).toBe('AA312345');
  });
});
