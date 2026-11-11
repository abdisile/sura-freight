import { RoleTabs } from '@/components/role-tabs';

// Customer area (ARCHITECTURE.md §7). Role guard is added with sign-in in M3; RLS protects the data regardless.
export default function CustomerLayout() {
  return (
    <RoleTabs
      tabs={[
        { name: 'index', titleKey: 'nav.customer.bookings' },
        { name: 'new-request', titleKey: 'nav.customer.newRequest' },
        { name: 'support', titleKey: 'nav.customer.support' },
        { name: 'account', titleKey: 'nav.customer.account' },
      ]}
    />
  );
}
