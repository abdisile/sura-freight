import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/hooks/use-theme';

import { TabBar, type TabIcon } from './tab-bar';

export type RoleTab = { name: string; titleKey: string; icon: TabIcon };

/** Bottom tabs for a role area (ARCHITECTURE.md §7), using the custom animated tab bar. */
export function RoleTabs({ tabs }: { tabs: RoleTab[] }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const icons = Object.fromEntries(tabs.map((tab) => [tab.name, tab.icon]));

  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} icons={icons} />}
      screenOptions={{
        headerShown: false,
        animation: 'shift',
        sceneStyle: { backgroundColor: theme.background },
      }}
    >
      {tabs.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: t(tab.titleKey) }} />
      ))}
    </Tabs>
  );
}
