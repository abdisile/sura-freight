import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/hooks/use-theme';

export type RoleTab = { name: string; titleKey: string };

/**
 * Bottom tabs for a role area (ARCHITECTURE.md §7). Text-only for now; icons come with the real screens.
 * Labels re-render when the language changes.
 */
export function RoleTabs({ tabs }: { tabs: RoleTab[] }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarIcon: () => null,
        tabBarIconStyle: { display: 'none' },
        tabBarActiveTintColor: theme.text,
        tabBarInactiveTintColor: theme.textSecondary,
        tabBarStyle: { backgroundColor: theme.background },
        tabBarLabelStyle: { fontFamily: 'NotoSansEthiopic_600SemiBold', fontSize: 12 },
      }}
    >
      {tabs.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: t(tab.titleKey) }} />
      ))}
    </Tabs>
  );
}
