import type { DriverApprovalStatus } from '@freight/shared';

import { canEdit } from '@/lib/driver-api';

/**
 * Why a driver's registration (details, vehicle, documents) can't be edited right now, as an i18n key,
 * or null when it can. The rule is unchanged (only drafts and "changes requested" are editable); this
 * only picks the right words: under review, approved (ask our team), or paused/closed.
 */
export function lockReason(status: DriverApprovalStatus, vehicleApproved = false): string | null {
  if (status === 'pending') return 'driver.details.locked';
  if (status === 'approved' || (vehicleApproved && canEdit(status))) return 'mobile.driver.lockedApproved';
  if (!canEdit(status)) return 'mobile.driver.lockedClosed';
  return null;
}
