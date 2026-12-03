import { createContext, forwardRef, useCallback, useContext, useEffect, useRef, type ReactNode } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type ScrollViewInstance,
  type ScrollViewProps,
  type ViewInstance,
} from 'react-native';

// Keeps the field being typed in visible above the keyboard (Expo SDK 58 guide: Android apps are
// edge-to-edge, so the window no longer resizes for the keyboard; a KeyboardAvoidingView needs a
// behaviour on both platforms). Built only from React Native itself, so it works the same in Expo Go
// and in installed builds. When the keyboard opens, or focus moves to another field, the focused field
// is scrolled into view with room below it for its hint or error and the next control.

/** Space kept below the focused field (its hint or error, and the next field or button). */
const ROOM_BELOW = 110;
const ROOM_ABOVE = 24;

const RevealContext = createContext<(() => void) | null>(null);

/** For inputs: call on focus so the field scrolls into view (no-op outside a KeyboardAwareScrollView). */
export function useRevealOnFocus(): () => void {
  const reveal = useContext(RevealContext);
  return useCallback(() => {
    // Let the keyboard and the padding below settle first.
    if (reveal) setTimeout(reveal, Platform.OS === 'android' ? 260 : 120);
  }, [reveal]);
}

export const KeyboardAwareScrollView = forwardRef<ScrollViewInstance, ScrollViewProps & { children: ReactNode }>(function KeyboardAwareScrollView(
  { children, onScroll, onLayout, contentContainerStyle, ...rest },
  ref,
) {
  const scroll = useRef<ScrollViewInstance | null>(null);
  const content = useRef<ViewInstance>(null);
  const offset = useRef(0);
  const viewport = useRef(0);
  const keyboardOpen = useRef(false);

  const reveal = useCallback(() => {
    // Phones only: the web preview (react-native-web) has no focused-input lookup, and browsers scroll
    // a focused field into view themselves.
    if (Platform.OS === 'web' || typeof TextInput.State?.currentlyFocusedInput !== 'function') return;
    const input = TextInput.State.currentlyFocusedInput();
    const container = content.current;
    if (!input || !container || !scroll.current || !viewport.current) return;
    input.measureLayout(
      container,
      (_x, y, _width, height) => {
        const top = offset.current;
        const bottom = top + viewport.current;
        if (y + height + ROOM_BELOW > bottom) {
          scroll.current?.scrollTo({ y: Math.max(0, y + height + ROOM_BELOW - viewport.current), animated: true });
        } else if (y - ROOM_ABOVE < top) {
          scroll.current?.scrollTo({ y: Math.max(0, y - ROOM_ABOVE), animated: true });
        }
      },
      () => {},
    );
  }, []);

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => {
      keyboardOpen.current = true;
      setTimeout(reveal, 60);
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      keyboardOpen.current = false;
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [reveal]);

  const setRef = useCallback(
    (node: ScrollViewInstance | null) => {
      scroll.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <RevealContext.Provider value={reveal}>
        <ScrollView
          ref={setRef}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          scrollEventThrottle={16}
          contentContainerStyle={contentContainerStyle}
          onScroll={(event) => {
            offset.current = event.nativeEvent.contentOffset.y;
            onScroll?.(event);
          }}
          onLayout={(event) => {
            viewport.current = event.nativeEvent.layout.height;
            // The padding for the keyboard just changed the visible area: keep the field in view.
            if (keyboardOpen.current) setTimeout(reveal, 0);
            onLayout?.(event);
          }}
          {...rest}
        >
          <View ref={content} collapsable={false} style={styles.grow}>
            {children}
          </View>
        </ScrollView>
      </RevealContext.Provider>
    </KeyboardAvoidingView>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flexGrow: 1 },
});
