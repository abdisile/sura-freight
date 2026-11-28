// Build variants (M7.9). app.json holds the shared settings; this file adds what differs per EAS
// build profile, so development, preview and production builds can sit side by side on one phone.
// APP_VARIANT is set per profile in eas.json; a plain `expo start` counts as development.
import type { ConfigContext, ExpoConfig } from 'expo/config';

type Variant = 'development' | 'preview' | 'production';
const variant: Variant = (['development', 'preview', 'production'] as const).find((v) => v === process.env.APP_VARIANT) ?? 'development';

// PLACEHOLDER(D-53): the final identifiers depend on the business name and domain (D-02) and the
// store accounts. Google Play never lets a package name change after the first upload (internal
// testing included), so confirm D-53 before the first store build.
const BASE_ID = 'et.freightethiopia.app';
const ID_SUFFIX: Record<Variant, string> = { development: '.dev', preview: '.preview', production: '' };
const NAME_SUFFIX: Record<Variant, string> = { development: ' (Dev)', preview: ' (Preview)', production: '' };

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: `${config.name ?? 'Freight Ethiopia'}${NAME_SUFFIX[variant]}`,
  slug: config.slug ?? 'freight-ethiopia',
  ios: { ...config.ios, bundleIdentifier: `${BASE_ID}${ID_SUFFIX[variant]}` },
  android: { ...config.android, package: `${BASE_ID}${ID_SUFFIX[variant]}` },
  extra: { ...config.extra, variant },
});
