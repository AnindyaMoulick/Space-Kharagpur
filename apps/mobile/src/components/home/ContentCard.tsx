import type { ReactNode } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Link, type Href } from "expo-router";
import { colors, radii, shadows, spacing, typography } from "@space-kharagpur/ui";

/**
 * The standard white card: radius 16, no border, one soft shadow, 16 of
 * padding. Everything on the home screen that isn't a banner or the darshan
 * hero is one of these.
 *
 * Composition over props: `image` and the text slots cover the common
 * shapes (event card, inspiration card), and anything more particular goes
 * in as `children` instead of growing another prop.
 */
export function ContentCard({
  image,
  title,
  subtitle,
  body,
  meta,
  footer,
  href,
  onPress,
  width,
  imageHeight = 150,
  style,
  children,
}: {
  /** Either a bundled `require(...)` asset or `{ uri }` for a remote one. */
  image?: ImageSourcePropType;
  title?: string;
  /** One-liner under the title — sans, warm brown. */
  subtitle?: string;
  /** Long copy. Same warm brown, generous line height. */
  body?: string;
  /** Italic metadata line (speaker names, dates). */
  meta?: string;
  /** Right-aligned action line, e.g. "See Event →". */
  footer?: string;
  href?: Href;
  onPress?: () => void;
  width?: number;
  imageHeight?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const content = (
    <View style={[styles.card, width !== undefined && { width }, style]}>
      {image ? <Image source={image} style={[styles.image, { height: imageHeight }]} /> : null}
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {meta ? <Text style={styles.meta}>{meta}</Text> : null}
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      {body ? <Text style={styles.body}>{body}</Text> : null}
      {children}
      {footer ? <Text style={styles.footer}>{footer}</Text> : null}
    </View>
  );

  if (href) {
    return (
      <Link href={href} asChild>
        <Pressable style={({ pressed }) => (pressed ? styles.pressed : undefined)}>{content}</Pressable>
      </Link>
    );
  }
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => (pressed ? styles.pressed : undefined)}>
        {content}
      </Pressable>
    );
  }
  return content;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.xs,
    ...shadows.card,
  },
  pressed: {
    opacity: 0.85,
  },
  image: {
    width: "100%",
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
    marginBottom: spacing.sm,
  },
  title: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  meta: {
    ...typography.meta,
    color: colors.textBody,
  },
  subtitle: {
    ...typography.body,
    color: colors.textBody,
  },
  body: {
    ...typography.body,
    color: colors.textBody,
  },
  footer: {
    ...typography.label,
    fontSize: 13,
    color: colors.accent,
    alignSelf: "flex-end",
    marginTop: spacing.sm,
  },
});
