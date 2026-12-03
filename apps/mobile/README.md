# Freight Ethiopia mobile app

Expo app for Android and iPhone. See the root [README](../../README.md) and [CLAUDE.md](../../CLAUDE.md).
Run from the repo root with `npm run dev:mobile`. Install Expo packages with `npx expo install <pkg>` from this folder.

## Testing on phones

**Android:** build an installable APK on Expo (EAS) with `npx eas-cli@latest build -p android --profile preview` from this folder. Its Expo build page has an install link and a QR code. To share a copy under a readable file name, run `node scripts/publish-apk.mjs <build id>` from the repository root: it attaches `Freight-Ethiopia-Preview-<version>-<build>.apk` to a GitHub release in the private repository.

**iPhone:** Apple only lets an app be installed outside the App Store when it is signed with a **paid Apple Developer Program membership** (US$99 a year, at https://developer.apple.com/programs/). Until you have one, iPhones can test in **Expo Go** (free in the App Store) while this computer runs the dev server on the same Wi-Fi: open `exp://<this computer's address>:8081` in Expo Go. Once the membership is active, there are two ways:

1. **TestFlight (easiest for testers).** Run `npx eas-cli@latest build -p ios --profile production`, then `npx eas-cli@latest submit -p ios --latest`. The first run asks you to sign in with your Apple ID and creates the certificates and the App Store Connect record. Then, in App Store Connect → TestFlight, add up to 100 internal testers by email. They install the **TestFlight** app and tap the invitation. No device registration is needed.
2. **Direct install (ad hoc).** Register each iPhone first: run `npx eas-cli@latest device:create`, then open the link it gives on that iPhone and install the profile. Then build with `npx eas-cli@latest build -p ios --profile preview`. Only iPhones registered before the build can install it (up to 100 a year). On iOS 16 or later, turn on Settings → Privacy & Security → Developer Mode.

The app already declares that it uses only standard HTTPS encryption (`ios.config.usesNonExemptEncryption: false`), so TestFlight does not stop each upload with the export-compliance question. The bundle identifier is `et.freightethiopia.app` (`.preview` for preview builds) until the business name is decided (D-53).
