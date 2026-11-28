import { RoleTabs } from '@/components/role-tabs';

// Driver area (ARCHITECTURE.md §7). Role guard is added with sign-in in M3; RLS protects the data regardless.
export default function DriverLayout() {
  return (
    <RoleTabs
      tabs={[
        { name: 'jobs', titleKey: 'nav.driver.jobs', icon: { idle: 'briefcase-outline', active: 'briefcase' } },
        { name: 'bids', titleKey: 'nav.driver.bids', icon: { idle: 'pricetag-outline', active: 'pricetag' } },
        { name: 'deliveries', titleKey: 'nav.driver.deliveries', icon: { idle: 'navigate-outline', active: 'navigate' } },
        { name: 'index', titleKey: 'nav.driver.status', icon: { idle: 'shield-checkmark-outline', active: 'shield-checkmark' } },
        { name: 'account', titleKey: 'nav.driver.account', icon: { idle: 'person-outline', active: 'person' } },
      ]}
    />
  );
}
