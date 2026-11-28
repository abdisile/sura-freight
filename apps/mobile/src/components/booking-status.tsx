import { BOOKING_STATUSES, type BookingStatus } from '@freight/shared';
import { useTranslation } from 'react-i18next';

import { StatusChip } from '@/components/ui';

/** Customer-friendly status label, coloured by who acts next (docs/DESIGN.md status groups). */
export function BookingStatusChip({ status, onDark = false }: { status: BookingStatus; onDark?: boolean }) {
  const { t } = useTranslation();
  return <StatusChip status={status} label={t(`booking.status.${status}`)} onDark={onDark} />;
}

/** How far along the booking is, 0..1 (for progress bars). */
export const bookingProgress = (status: BookingStatus) => BOOKING_STATUSES.indexOf(status) / (BOOKING_STATUSES.length - 1);

/** Statuses where the customer has to do something next. */
export const NEEDS_CUSTOMER: BookingStatus[] = ['quoted', 'awaiting_payment'];
export const FINISHED: BookingStatus[] = ['delivered', 'settled'];

// Dates and times: one shared implementation for the app and the website (D-47, Ethiopian time).
export { formatDay, formatMoment } from '@freight/shared';
