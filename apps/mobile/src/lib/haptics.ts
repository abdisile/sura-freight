import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const enabled = Platform.OS === 'ios' || Platform.OS === 'android';

/** Light tap, for button presses. Never throws (some devices have no haptic engine). */
export function tapFeedback() {
  if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** Selection tick, for switching tabs or options. */
export function selectionFeedback() {
  if (enabled) Haptics.selectionAsync().catch(() => {});
}
