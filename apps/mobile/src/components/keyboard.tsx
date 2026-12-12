import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import {
  Keyboard,
  KeyboardAvoidingView as RNKeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
} from "react-native";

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
      const top = event.endCoordinates.screenY;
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
  }, [scrollToFocusedInput]);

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
 * React Native's KeyboardAvoidingView, with `behavior="padding"` on both
 * platforms and the vertical offset worked out for you. RN measures the view
 * relative to its parent, not the screen, so anything above it (a stack
 * header, the status bar) made it pad too little; this measures the view's
 * real position on screen and passes the difference as the offset. Use it
 * for chat-style screens with an input pinned to the bottom.
 */
export function KeyboardAvoidingView({
  children,
  onLayout,
  ...rest
}: Omit<ComponentProps<typeof RNKeyboardAvoidingView>, "behavior" | "keyboardVerticalOffset">) {
  const [offset, setOffset] = useState(0);

  const handleLayout = (event: LayoutChangeEvent) => {
    const { y } = event.nativeEvent.layout;
    const target = event.currentTarget as unknown as Pick<View, "measureInWindow"> | null;
    target?.measureInWindow?.((_x, windowY) => setOffset(windowY - y));
    onLayout?.(event);
  };

  return (
    <RNKeyboardAvoidingView behavior="padding" keyboardVerticalOffset={offset} onLayout={handleLayout} {...rest}>
      {children}
    </RNKeyboardAvoidingView>
  );
}

