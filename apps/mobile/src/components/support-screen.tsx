import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, LinearTransition, ReduceMotion, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { Button } from '@/components/button';
import { Screen } from '@/components/curved-header';
import { Card, CardTitle, Enter } from '@/components/ui';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { getSupabase } from '@/lib/supabase';

type Contact = { phone: string | null; hours: string | null; email?: string | null };
const STEPS = { customer: ['s1', 's2', 's3', 's4'], driver: ['s1', 's2', 's3', 's4'] } as const;
const FAQ = { customer: ['q1', 'q2', 'q3', 'q4', 'q5'], driver: ['q1', 'q2', 'q3', 'q4', 'q5'] } as const;

/**
 * Support for customers and drivers: the business contact (setting support.contact, PLACEHOLDER(D-46)
 * until decided), how it works for this role, common questions and the safety rules.
 */
export function SupportScreen({ back = false }: { back?: boolean }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const { profile } = useAuth();
  const role = profile?.role === 'driver' ? 'driver' : 'customer';
  const [contact, setContact] = useState<Contact | null | undefined>(undefined);

  useEffect(() => {
    getSupabase()
      .from('app_settings')
      .select('value')
      .eq('key', 'support.contact')
      .maybeSingle()
      .then(({ data }) => setContact((data?.value as Contact | null) ?? null));
  }, []);

  const phone = contact?.phone ?? null;

  return (
    <Screen back={back} fallback="/" eyebrow={t('mobile.support.eyebrow')} title={t('nav.customer.support')} subtitle={t('mobile.support.subtitle')}>
      <Enter index={0}>
        <Card>
          <CardTitle icon="headset-outline" title={t('mobile.support.contactTitle')} />
          {contact === undefined ? null : phone ? (
            <>
              <Text style={[styles.big, { color: theme.text, fontFamily: type.heading }]}>{phone}</Text>
              {contact?.hours ? <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{contact.hours}</Text> : null}
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Button label={t('mobile.support.call')} icon="call" iconPosition="left" size="md" onPress={() => Linking.openURL(`tel:${phone.replace(/\s+/g, '')}`)} />
                </View>
                <View style={styles.flex}>
                  <Button label={t('mobile.support.sms')} icon="chatbubble-outline" iconPosition="left" size="md" variant="secondary" onPress={() => Linking.openURL(`sms:${phone.replace(/\s+/g, '')}`)} />
                </View>
              </View>
            </>
          ) : (
            <View style={[styles.notice, { backgroundColor: theme.sunSoft }]}>
              <Ionicons name="time-outline" size={18} color={theme.text} />
              <Text style={[styles.small, styles.flex, { color: theme.text, fontFamily: type.body }]}>{t('mobile.support.notSetYet')}</Text>
            </View>
          )}
        </Card>
      </Enter>

      <Enter index={1}>
        <Card>
          <CardTitle icon="map-outline" title={t('mobile.support.howTitle')} />
          {STEPS[role].map((step, i) => (
            <View key={step} style={styles.step}>
              <View style={[styles.stepNo, { backgroundColor: theme.primary }]}>
                <Text style={[styles.stepNoText, { fontFamily: type.heading }]}>{i + 1}</Text>
              </View>
              <View style={styles.flex}>
                <Text style={[styles.stepTitle, { color: theme.text, fontFamily: type.bodyBold }]}>{t(`mobile.support.how.${role}.${step}Title`)}</Text>
                <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t(`mobile.support.how.${role}.${step}Body`)}</Text>
              </View>
            </View>
          ))}
        </Card>
      </Enter>

      <Enter index={2}>
        <Card>
          <CardTitle icon="help-circle-outline" title={t('mobile.support.faqTitle')} />
          {FAQ[role].map((q) => (
            <Question key={q} question={t(`mobile.support.faq.${role}.${q}`)} answer={t(`mobile.support.faq.${role}.${q}Answer`)} />
          ))}
        </Card>
      </Enter>

      <Enter index={3}>
        <Card style={{ backgroundColor: theme.primaryFaint, borderColor: theme.primarySoft }}>
          <CardTitle icon="shield-checkmark-outline" title={t('mobile.support.safetyTitle')} />
          {(['r1', 'r2', 'r3'] as const).map((r) => (
            <View key={r} style={styles.rule}>
              <Ionicons name="checkmark-circle" size={18} color={theme.primary} />
              <Text style={[styles.small, styles.flex, { color: theme.ink2, fontFamily: type.body }]}>{t(`mobile.support.safety.${role}.${r}`)}</Text>
            </View>
          ))}
        </Card>
      </Enter>
    </Screen>
  );
}

/** One question that opens to show its answer (animated, reduced motion respected). */
function Question({ question, answer }: { question: string; answer: string }) {
  const theme = useTheme();
  const type = useTypeface();
  const [open, setOpen] = useState(false);
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: withTiming(open ? '180deg' : '0deg', { duration: 200 }) }] }));
  return (
    <Animated.View layout={LinearTransition.duration(220).reduceMotion(ReduceMotion.System)} style={[styles.question, { borderTopColor: theme.line }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((v) => !v)} style={styles.questionRow}>
        <Text style={[styles.questionText, { color: theme.text, fontFamily: type.bodyBold }]}>{question}</Text>
        <Animated.View style={chevron}>
          <Ionicons name="chevron-down" size={18} color={theme.textSecondary} />
        </Animated.View>
      </Pressable>
      {open && (
        <Animated.Text entering={FadeIn.duration(200).reduceMotion(ReduceMotion.System)} style={[styles.small, { color: theme.ink2, fontFamily: type.body }]}>
          {answer}
        </Animated.Text>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: 10 },
  big: { fontSize: 22, letterSpacing: 0.3 },
  small: { fontSize: 13.5, lineHeight: 20 },
  notice: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, alignItems: 'center' },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stepNo: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stepNoText: { color: '#FFFFFF', fontSize: 13 },
  stepTitle: { fontSize: 14.5, marginBottom: 2 },
  question: { borderTopWidth: 1, paddingTop: 10, gap: 6 },
  questionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  questionText: { flex: 1, fontSize: 14.5 },
  rule: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
});
