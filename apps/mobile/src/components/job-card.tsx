import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { formatDay } from '@/components/booking-status';
import { DeadlineChip } from '@/components/countdown';
import { PressableScale, StatusChip } from '@/components/ui';
import { cardShadow, Tints, type Tint } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import type { Job } from '@/lib/jobs-api';

type Glyph = keyof typeof MaterialCommunityIcons.glyphMap;

/** An icon and a tint per type of goods, so a long list can be scanned at a glance. */
export const CARGO_LOOK: Record<string, { icon: Glyph; tint: Tint }> = {
  general_goods: { icon: 'package-variant-closed', tint: 'blue' },
  agricultural_produce: { icon: 'sprout', tint: 'green' },
  construction_materials: { icon: 'wall', tint: 'amber' },
  household_furniture: { icon: 'sofa-outline', tint: 'aqua' },
  packaged_food_drinks: { icon: 'food-apple-outline', tint: 'amber' },
  electronics: { icon: 'television', tint: 'blue' },
  machinery_parts: { icon: 'cog-outline', tint: 'aqua' },
};
export const cargoLook = (code: string) => CARGO_LOOK[code] ?? { icon: 'package-variant' as Glyph, tint: 'blue' as Tint };

/**
 * One job in a list: goods icon, route, goods and job code, weight and collection day, and the live
 * bidding countdown (or "You bid"). Compact, so long lists stay easy to scan.
 */
export function JobRow({ job, bid, onPress, onExpire }: { job: Job; bid: boolean; onPress: () => void; onExpire?: () => void }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const look = cargoLook(job.cargo_category);
  const tint = Tints[look.tint];
  return (
    <PressableScale accessibilityLabel={`${job.job_code}, ${job.pickup_city} → ${job.delivery_city}, ${job.goods_summary}`} onPress={onPress}>
      <View style={[styles.row, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)]}>
        <View style={[styles.tile, { backgroundColor: tint.bg }]}>
          <MaterialCommunityIcons name={look.icon} size={22} color={tint.fg} />
        </View>
        <View style={styles.body}>
          <View style={styles.top}>
            <Text numberOfLines={1} style={[styles.route, { color: theme.text, fontFamily: type.bodyBold }]}>
              {`${job.pickup_city} → ${job.delivery_city}`}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
          </View>
          <Text numberOfLines={1} style={[styles.goods, { color: theme.ink2, fontFamily: type.body }]}>
            {`${job.job_code} · ${job.goods_summary}`}
          </Text>
          <View style={styles.bottom}>
            <Text numberOfLines={1} style={[styles.meta, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>
              {`${Number(job.weight_kg).toLocaleString()} kg · ${formatDay(job.collection_date, i18n.language)}`}
            </Text>
            {bid ? <StatusChip tone="done" label={t('jobs.youBid')} /> : <DeadlineChip deadline={job.bid_deadline} onExpire={onExpire} />}
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, borderRadius: 18, borderWidth: 1, padding: 14 },
  tile: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 4 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  route: { flex: 1, fontSize: 15.5 },
  goods: { fontSize: 13, lineHeight: 18 },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 2 },
  meta: { flex: 1, fontSize: 12.5 },
});
