import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { onReconnect, useOnline } from '@/lib/online';

/**
 * Poor connectivity (M7.6): a small pill at the top centre while the phone is offline, and briefly
 * "Back online" when the connection returns. Screens catch up by themselves on reconnect
 * (useLiveRefresh). Small and centred so the back button and header icons stay visible; it never
 * blocks touches, and forms keep what was typed.
 */
export function OfflineBanner() {
  const { t } = useTranslation();
  const type = useTypeface();
  const insets = useSafeAreaInsets();
  const online = useOnline();
  const [back, setBack] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = onReconnect(() => {
      setBack(true);
      clearTimeout(timer);
      timer = setTimeout(() => setBack(false), 4000);
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, []);

  if (online && !back) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + 4 }]}>
      <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.bar}>
        <Ionicons name={online ? 'cloud-done-outline' : 'cloud-offline-outline'} size={16} color={online ? '#9BE3B0' : Brand.coral} />
        <Text numberOfLines={1} style={[styles.title, { fontFamily: type.bodyBold }]}>
          {online ? t('offline.back') : t('offline.title')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 50 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: 260,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: Brand.navy,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  title: { flexShrink: 1, color: '#FFFFFF', fontSize: 13 },
});
