import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { unreadCount } from '@/lib/notifications-api';
import { useLiveRefresh } from '@/lib/realtime';

/** Bell with the number of unread notifications. Updates live. `onDark` for the green headers. */
export function NotificationBell({ onDark = false }: { onDark?: boolean }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const { session } = useAuth();
  const userId = session?.user.id;
  const [count, setCount] = useState(0);

  const load = useCallback(() => {
    unreadCount().then(setCount, () => {});
  }, []);
  useEffect(() => {
    unreadCount().then(setCount, () => {});
  }, []);
  useLiveRefresh(userId ? [{ table: 'notifications', filter: `user_id=eq.${userId}` }] : null, load);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count ? t('notifications.unread', { count }) : t('notifications.title')}
      onPress={() => router.push('/notifications')}
      hitSlop={10}
      style={[styles.bell, { backgroundColor: onDark ? 'rgba(255,255,255,0.18)' : theme.surface }]}
    >
      <Ionicons name={count ? 'notifications' : 'notifications-outline'} size={22} color={onDark ? '#FFFFFF' : theme.text} />
      {count > 0 && (
        <View style={styles.badge}>
          <Text style={[styles.badgeText, { fontFamily: type.bodyBold }]}>{count > 9 ? '9+' : count}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bell: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 4,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: Brand.sun,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 11, color: Brand.navy },
});
