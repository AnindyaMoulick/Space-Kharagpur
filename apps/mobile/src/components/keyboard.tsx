import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  TextInput,
  View,
  type KeyboardEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
  type ViewProps,
} from "react-native";
import { useWindowBottomInset } from "./safeArea";

/**
 * Where the keyboard's top edge is on screen, in the same coordinates as
 * measureInWindow.
 *
 * On Android, React Native reports `screenY` from the window's visible area,
 * and on many phones (MIUI and other edge-to-edge setups, where the window
 * doesn't shrink for the keyboard) that area doesn't shrink either: `screenY`
 * then sits near the bottom of the screen and anything trusting it ends up
 * under the keyboard. `height` comes from the keyboard's real insets (minus
 * the navigation bar), so the top is also worked out from the screen height,
 * and the higher of the two wins.
 */
export function keyboardTopFrom(event: KeyboardEvent, navigationBarInset: number): number {
  const { screenY, height } = event.endCoordinates;
  if (Platform.OS !== "android") return screenY;
  const fromHeight = Dimensions.get("screen").height - (height + navigationBarInset);
  return Math.min(screenY, fromHeight);
}

const SHOW_EVENT = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
const HIDE_EVENT = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

/**
 * For chat-style screens: how much bottom padding a full-height view needs
 * so whatever sits at its bottom (a message box) rides right on top of the
 * keyboard. Compares the view's real bottom edge on screen with the
 * keyboard's top edge, re-measuring when the keyboard moves and when the view
 * itself changes size — so it's right whether or not the window also shrinks
 * for the keyboard. Attach `frameRef` and `measureFrame` (onLayout) to the
 * view and apply `keyboardPad` as its paddingBottom.
 */
export function useKeyboardOverlap() {
  const frameRef = useRef<View>(null);
  const navigationBarInset = useWindowBottomInset();
  const [keyboardTop, setKeyboardTop] = useState<number | null>(null);
  const [frameBottom, setFrameBottom] = useState<number | null>(null);

  const measureFrame = useCallback(() => {
    frameRef.current?.measureInWindow((_x, y, _width, height) => setFrameBottom(y + height));
  }, []);

  useEffect(() => {
    const show = Keyboard.addListener(SHOW_EVENT, (event) => {
      setKeyboardTop(keyboardTopFrom(event, navigationBarInset));
      measureFrame();
    });
    const hide = Keyboard.addListener(HIDE_EVENT, () => setKeyboardTop(null));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [measureFrame, navigationBarInset]);

  const keyboardPad = keyboardTop === null || frameBottom === null ? 0 : Math.max(0, frameBottom - keyboardTop);
  return { frameRef, measureFrame, keyboardPad, keyboardOpen: keyboardTop !== null };
}

/*
 * Why these exist: the app is edge-to-edge (enforced since Expo SDK 54), and
 * on edge-to-edge Android the window no longer shrinks when the keyboard
 * opens, so `adjustResize` alone does nothing visible. Screens have to make
 * room for the keyboard themselves. Both components below are plain JS (no
 * native module), so they ship through `eas update`.
 */

export type KeyboardAwareScrollViewHandle = {
  /** Scroll the focused text input (plus `bottomOffset`) above the keyboard. */
  scrollToFocusedInput: () => void;
  scrollToEnd: (options?: { animated?: boolean }) => void;
};

type KeyboardAwareScrollViewProps = ScrollViewProps & {
  /** Space to keep visible below the focused input, e.g. for a submit button. */
  bottomOffset?: number;
};

/**
 * A ScrollView for forms. When the keyboard opens it pads its content by
 * however much of it the keyboard covers, then scrolls the focused input
 * into view. Call `scrollToFocusedInput()` from an input's onFocus to handle
 * focus moving between fields while the keyboard is already open.
 */
export const KeyboardAwareScrollView = forwardRef<
  KeyboardAwareScrollViewHandle,
  KeyboardAwareScrollViewProps
>(function KeyboardAwareScrollView(
  { bottomOffset = 24, contentContainerStyle, onScroll, children, ...rest },
  ref,
) {
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const keyboardTop = useRef<number | null>(null);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const navigationBarInset = useWindowBottomInset();

  const scrollToFocusedInput = useCallback(() => {
    // Let the keyboard inset render first.
    setTimeout(() => {
      const input = TextInput.State.currentlyFocusedInput();
      const top = keyboardTop.current;
      if (!input || top == null) return;
      input.measureInWindow((_x, y, _width, height) => {
        const overlap = y + height + bottomOffset - top;
        if (overlap > 0) {
          scrollRef.current?.scrollTo({ y: scrollY.current + overlap, animated: true });
        }
      });
    }, 60);
  }, [bottomOffset]);

  useImperativeHandle(
    ref,
    () => ({
      scrollToFocusedInput,
      scrollToEnd: (options) => scrollRef.current?.scrollToEnd(options),
    }),
    [scrollToFocusedInput],
  );

  useEffect(() => {
    // iOS: ScrollView's automaticallyAdjustKeyboardInsets (below) does this.
    if (Platform.OS === "ios") return;
    const show = Keyboard.addListener("keyboardDidShow", (event) => {
      const top = keyboardTopFrom(event, navigationBarInset);
      keyboardTop.current = top;
      const native = scrollRef.current?.getNativeScrollRef();
      if (!native) return;
      native.measureInWindow((_x, y, _width, height) => {
        setKeyboardInset(Math.max(0, y + height - top));
        scrollToFocusedInput();
      });
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      keyboardTop.current = null;
      setKeyboardInset(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [scrollToFocusedInput, navigationBarInset]);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = event.nativeEvent.contentOffset.y;
    onScroll?.(event);
  };

  return (
    <ScrollView
      ref={scrollRef}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
      automaticallyAdjustKeyboardInsets
      {...rest}
      onScroll={handleScroll}
      scrollEventThrottle={16}
      contentContainerStyle={[contentContainerStyle, keyboardInset > 0 && { paddingBottom: keyboardInset + bottomOffset }]}
    >
      {children}
    </ScrollView>
  );
});

/**
 * A view that keeps its bottom edge on top of the keyboard: use it as the
 * root of chat-style screens with an input pinned to the bottom (list with
 * flex: 1 above, input row below). Built on useKeyboardOverlap rather than
 * React Native's KeyboardAvoidingView, which trusts `screenY` and so left the
 * input under the keyboard on MIUI and similar phones.
 */
export function KeyboardAvoidingView({ style, children, onLayout, ...rest }: ViewProps) {
  const { frameRef, measureFrame, keyboardPad } = useKeyboardOverlap();
  return (
    <View
      ref={frameRef}
      onLayout={(event) => {
        measureFrame();
        onLayout?.(event);
      }}
      style={[style, { paddingBottom: keyboardPad }]}
      {...rest}
    >
      {children}
    </View>
  );
}
