import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AuthLayout } from '@/components/auth-layout';
import { Button } from '@/components/button';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormMessage } from '@/components/form-message';
import { useAuth } from '@/lib/auth';

/** Admins who sign in on the phone: staff tools are web-only (DECISIONS D-04). */
export default function AdminOnWebScreen() {
  const { t } = useTranslation();
  const { signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  return (
    <AuthLayout title={t('admin.useWebsiteTitle')} showBack={false}>
      <FormMessage tone="info">{t('admin.useWebsiteBody')}</FormMessage>
      <Button
        label={t('auth.signOut')}
        variant="outline"
        icon={'log-out-outline' satisfies keyof typeof Ionicons.glyphMap}
        iconPosition="left"
        onPress={() => setConfirming(true)}
      />
      <ConfirmDialog
        visible={confirming}
        icon="log-out-outline"
        title={t('mobile.signOut.title')}
        body={t('mobile.signOut.body')}
        confirmLabel={t('auth.signOut')}
        cancelLabel={t('mobile.signOut.cancel')}
        destructive
        busy={busy}
        onCancel={() => setConfirming(false)}
        onConfirm={async () => {
          if (busy) return;
          setBusy(true);
          await signOut();
        }}
      />
    </AuthLayout>
  );
}
