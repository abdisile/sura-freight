import { RoleTabs } from '@/components/role-tabs';

// Customer area (ARCHITECTURE.md §7). Role guard is added with sign-in in M3; RLS protects the data regardless.
export default function CustomerLayout() {
  return (
    <RoleTabs
      tabs={[
        { name: 'index', titleKey: 'nav.customer.bookings', icon: { idle: 'cube-outline', active: 'cube' } },
        { name: 'new-request', titleKey: 'nav.customer.newRequest', icon: { idle: 'add-circle-outline', active: 'add-circle' } },
        { name: 'support', titleKey: 'nav.customer.support', icon: { idle: 'chatbubble-ellipses-outline', active: 'chatbubble-ellipses' } },
        { name: 'account', titleKey: 'nav.customer.account', icon: { idle: 'person-outline', active: 'person' } },
      ]}
    />
  );
}
