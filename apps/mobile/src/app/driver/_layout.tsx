import { RoleTabs } from '@/components/role-tabs';

// Driver area (ARCHITECTURE.md §7). Role guard is added with sign-in in M3; RLS protects the data regardless.
export default function DriverLayout() {
  return (
    <RoleTabs
      tabs={[
        { name: 'index', titleKey: 'nav.driver.status' },
        { name: 'jobs', titleKey: 'nav.driver.jobs' },
        { name: 'bids', titleKey: 'nav.driver.bids' },
        { name: 'deliveries', titleKey: 'nav.driver.deliveries' },
        { name: 'account', titleKey: 'nav.driver.account' },
      ]}
    />
  );
}
