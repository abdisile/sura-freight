import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, LinearTransition, ReduceMotion } from 'react-native-reanimated';

import { Button } from '@/components/button';
import { Screen } from '@/components/curved-header';
import { Card, CardTitle, Enter } from '@/components/ui';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { getSupabase } from '@/lib/supabase';

type Contact = { phone: string | null; hours: string | null; email?: string | null };
const QUESTIONS = ['q1', 'q2', 'q3'] as const;

/**
 * Support for customers and drivers, kept short (your request): how to reach the team (setting
 * support.contact, PLACEHOLDER(D-46) until decided) and three quick answers for this role.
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
  const dial = phone?.replace(/\s+/g, '') ?? '';

  return (
    <Screen back={back} fallback="/" title={t('nav.customer.support')} subtitle={t('mobile.support.subtitle')}>
      <Enter index={0}>
        <Card>
          <CardTitle icon="headset-outline" title={t('mobile.support.contactTitle')} />
          {contact === undefined ? null : phone ? (
            <>
              <Text style={[styles.big, { color: theme.text, fontFamily: type.heading }]}>{phone}</Text>
              {contact?.hours ? <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{contact.hours}</Text> : null}
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Button label={t('mobile.support.call')} icon="call" iconPosition="left" size="md" onPress={() => Linking.openURL(`tel:${dial}`)} />
                </View>
                <View style={styles.flex}>
                  <Button label={t('mobile.support.sms')} icon="chatbubble-outline" iconPosition="left" size="md" variant="secondary" onPress={() => Linking.openURL(`sms:${dial}`)} />
                </View>
              </View>
            </>
          ) : (
            <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('mobile.support.notSetYet')}</Text>
          )}
        </Card>
      </Enter>

      <Enter index={1}>
        <Card>
          <CardTitle icon="help-circle-outline" title={t('mobile.support.faqTitle')} />
          {QUESTIONS.map((q, i) => (
            <Question key={q} first={i === 0} question={t(`mobile.support.faq.${role}.${q}`)} answer={t(`mobile.support.faq.${role}.${q}Answer`)} />
          ))}
        </Card>
      </Enter>
    </Screen>
  );
}

/** A question that opens to a one-line answer. */
function Question({ question, answer, first }: { question: string; answer: string; first: boolean }) {
  const theme = useTheme();
  const type = useTypeface();
  const [open, setOpen] = useState(false);
  return (
    <Animated.View layout={LinearTransition.duration(200).reduceMotion(ReduceMotion.System)} style={[styles.question, !first && { borderTopWidth: 1, borderTopColor: theme.line }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((v) => !v)} style={styles.questionRow}>
        <Text style={[styles.questionText, { color: theme.text, fontFamily: type.bodyBold }]}>{question}</Text>
        <Ionicons name={open ? 'remove' : 'add'} size={20} color={theme.primary} />
      </Pressable>
      {open && (
        <Animated.Text entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)} style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>
          {answer}
        </Animated.Text>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: 10 },
  big: { fontSize: 24, letterSpacing: 0.3 },
  small: { fontSize: 14.5, lineHeight: 21 },
  question: { paddingVertical: 4, gap: 6 },
  questionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  questionText: { flex: 1, fontSize: 15 },
});
