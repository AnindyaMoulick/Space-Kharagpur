import { useCallback, useRef, useState } from "react";

/**
 * Deliberately not Alert.alert — react-native-web's Alert.alert() is a
 * hard no-op (see docs/follow-up.md), so a save/share success-or-failure
 * toast built on it would silently vanish on web. This is a small
 * self-contained banner instead: render <ToastBanner message={message} />
 * near the bottom of whichever screen calls show().
 */
export function useToast() {
  const [message, setMessage] = useState<string | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((text: string) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setMessage(text);
    timeoutRef.current = setTimeout(() => setMessage(null), 2500);
  }, []);

  return { message, show };
}
