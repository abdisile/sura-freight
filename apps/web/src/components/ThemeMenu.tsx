'use client';

import { useT } from '@/lib/i18n-client';
import { setThemeMode, THEME_MODES, useResolvedTheme, useThemeMode, type ThemeMode } from '@/lib/theme';

import { Icon, type IconName } from './icons';
import { MenuButton } from './MenuButton';

const ICON: Record<ThemeMode, IconName> = { light: 'sun', dark: 'moon', system: 'monitor' };

/** Sun/moon button next to the language menu: Light, Dark or System (saved on this device). */
export function ThemeMenu({ tone = 'default' }: { tone?: 'default' | 'onBlue' | 'ghost' }) {
  const { t } = useT();
  const mode = useThemeMode();
  const resolved = useResolvedTheme();
  return (
    <MenuButton
      label={`${t('web.theme.label')}: ${t(`web.theme.${mode}`)}`}
      tone={tone}
      compact
      button={<Icon name={resolved === 'dark' ? 'moon' : 'sun'} size={18} />}
      items={THEME_MODES.map((m) => ({
        key: m,
        label: (
          <span className="flex items-center gap-2.5">
            <Icon name={ICON[m]} size={16} />
            {t(`web.theme.${m}`)}
          </span>
        ),
        checked: m === mode,
        onSelect: () => setThemeMode(m),
      }))}
    />
  );
}

/** The same choice as radio buttons, for the account page. */
export function ThemeChoice() {
  const { t } = useT();
  const mode = useThemeMode();
  return (
    <fieldset>
      <legend className="sr-only">{t('web.theme.label')}</legend>
      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-brand-50 p-1.5">
        {THEME_MODES.map((m) => (
          <label
            key={m}
            className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl px-2 py-3 text-sm font-semibold transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500 ${
              m === mode ? 'bg-surface text-brand-600 shadow-soft' : 'text-ink-2 hover:text-brand-600'
            }`}
          >
            <input type="radio" name="theme" value={m} checked={m === mode} onChange={() => setThemeMode(m)} className="sr-only" />
            <Icon name={ICON[m]} size={20} />
            {t(`web.theme.${m}`)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
