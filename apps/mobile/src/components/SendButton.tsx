import { Pressable, StyleSheet } from "react-native";
import Svg, { Path } from "react-native-svg";
import { colors } from "@space-kharagpur/ui";

export const SEND_BUTTON_SIZE = 48;

/**
 * Round send button with a paper-plane arrow, like WhatsApp's. 48px, greyed
 * out and inactive while there's nothing to send.
 */
export function SendButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.button, pressed && styles.pressed, disabled && styles.disabled]}
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel="Send"
      accessibilityState={{ disabled: Boolean(disabled) }}
    >
      <Svg width={22} height={22} viewBox="0 0 24 24" fill={colors.card} style={styles.icon}>
        <Path d="M3.4 20.4 21.85 12.48a.5.5 0 0 0 0-.92L3.4 3.6a.5.5 0 0 0-.69.58L4.9 11l9.1 1-9.1 1-2.19 6.82a.5.5 0 0 0 .69.58z" />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: SEND_BUTTON_SIZE,
    height: SEND_BUTTON_SIZE,
    borderRadius: SEND_BUTTON_SIZE / 2,
    backgroundColor: colors.saffron[500],
    alignItems: "center",
    justifyContent: "center",
  },
  // The plane's visual centre sits left of its box.
  icon: { marginLeft: 3 },
  pressed: { backgroundColor: colors.saffron[600] },
  disabled: { opacity: 0.45 },
});
